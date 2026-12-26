//! The app: startup (storage, session restore, hooks), the eframe app and the page glue.

use std::cell::RefCell;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use effectcraft_engine::Session;

use crate::startup::Startup;
use crate::{api, audio, browse, config_file, diskcache, files, frames, persist, storage, worker};
use effectcraft_ui_egui::EffectcraftApp;
use serde_json::json;
use wasm_bindgen::prelude::*;

#[wasm_bindgen(module = "/js/host.js")]
extern "C" {
    #[wasm_bindgen(js_name = showDeviceLost)]
    fn show_device_lost(message: &str, kept: bool);
    #[wasm_bindgen(js_name = installCanvasShortcuts)]
    fn install_canvas_shortcuts(canvas: &web_sys::HtmlCanvasElement);
}

/// Work for the UI thread with access to the app (posted by async tasks: picked files…).
type Action = Box<dyn FnOnce(&mut EffectcraftApp)>;

static WORKER: AtomicBool = AtomicBool::new(false);

/// Running inside a Web Worker (no page, no downloads).
pub fn is_worker() -> bool {
    WORKER.load(Ordering::Relaxed)
}

pub(crate) fn set_worker() {
    WORKER.store(true, Ordering::Relaxed);
}

/// `rel` resolved against the page's URL (`worker.js`, `audio-worklet.js`); `""` = the page's
/// folder.
pub fn page_url(rel: &str) -> String {
    let href = web_sys::window().and_then(|w| w.location().href().ok()).unwrap_or_default();
    web_sys::Url::new_with_base(if rel.is_empty() { "./" } else { rel }, &href).map(|u| u.href()).unwrap_or_else(|_| rel.to_string())
}

thread_local! {
    static ACTIONS: RefCell<Vec<Action>> = const { RefCell::new(Vec::new()) };
    static CTX: RefCell<Option<egui::Context>> = const { RefCell::new(None) };
}

/// Run `f` on the UI thread at the next frame.
pub fn post(f: impl FnOnce(&mut EffectcraftApp) + 'static) {
    ACTIONS.with(|a| a.borrow_mut().push(Box::new(f)));
    repaint();
}

/// Ask for a UI frame.
pub fn repaint() {
    CTX.with(|c| {
        if let Some(c) = c.borrow().as_ref() {
            c.request_repaint();
        }
    });
}

/// Open a project or import media from table paths (picked or dropped files).
pub(crate) fn open_or_import(app: &mut EffectcraftApp, paths: Vec<String>) {
    let (projects, media): (Vec<String>, Vec<String>) = paths.into_iter().partition(|p| p.to_ascii_lowercase().ends_with(".ecproj"));
    if let Some(p) = projects.last()
        && let Err(e) = app.session.execute("file.open", json!({"path": p}))
    {
        app.ui.status = e.to_string();
    }
    if !media.is_empty() {
        match app.session.execute("file.import", json!({"paths": media})) {
            Ok(r) => {
                if let Some(errs) = r["errors"].as_array().filter(|e| !e.is_empty()) {
                    app.ui.status = errs.iter().filter_map(|e| e.as_str()).collect::<Vec<_>>().join("; ");
                }
            }
            Err(e) => app.ui.status = e.to_string(),
        }
    }
}

/// The eframe app: the shared EffectCraft UI plus the browser host's per-frame duties.
pub struct WebApp {
    pub app: EffectcraftApp,
    /// Keep the session snapshot (off with `?empty`; off with an explicit `"demo"` startup until
    /// the user's own work begins, see `demo_start`).
    pub persist: bool,
    /// Started on the demo by the config: the snapshot stays off, so the demo never replaces the
    /// last visit's project, until the user opens a project from a file or edits the demo.
    pub demo_start: bool,
    /// The last title written to `document.title`.
    pub document_title: String,
}

impl eframe::App for WebApp {
    /// Take dropped files out of `raw_input` before eframe can replay them on a hidden tab, read them asynchronously
    /// through `open_or_import`, then run the shared app's input hook.
    fn raw_input_hook(&mut self, ctx: &egui::Context, raw_input: &mut egui::RawInput) {
        // Files dropped on the page are input: read them here, where the browser's drop event is
        // still the current pass's, not from a later (possibly logic-only) tick.
        //
        // The list is *taken* out of the raw input: a hidden tab runs `logic` and eframe appends
        // the same prepared raw input back for the next pass, so leaving the files there would
        // import them again on every hidden logic tick.
        let dropped_files = std::mem::take(&mut raw_input.dropped_files);
        let dropped: Vec<web_sys::File> = dropped_files.iter().filter_map(|f| f.web_file().cloned()).collect();
        if !dropped.is_empty() {
            files::read_files(dropped, |paths| post(move |app| open_or_import(app, paths)));
        }
        self.app.raw_input_hook(ctx, raw_input);
    }

    /// The browser host's logic tick: run queued UI actions, tick the shared app, poll API replies, flush Render
    /// Queue downloads, persist the session snapshot when enabled, publish GPU/frame-worker/disk-cache info, close
    /// the IME pass and run the root window's close path.
    fn logic(&mut self, ctx: &egui::Context, frame: &mut eframe::Frame) {
        let actions = ACTIONS.with(|a| std::mem::take(&mut *a.borrow_mut()));
        for f in actions {
            f(&mut self.app);
        }
        self.app.tick(ctx, frame);
        // Undo/Redo (or a sibling edit) may need the prior accepted revision of a path whose
        // reload replaced it before the edit committed; swap it back before anything renders.
        files::reconcile_accepted(&self.app.session.project);
        // eframe on the web ignores `ViewportCommand::Title`: the tab title follows the open document here.
        if self.app.window_title() != self.document_title {
            self.document_title = self.app.window_title().to_owned();
            set_document_title(&self.document_title);
        }
        api::poll_replies();
        // Render Queue outputs written this frame (here or by a worker) → downloads.
        files::flush_downloads();
        // The user's own work after a demo start is worth keeping too: turn the snapshot on.
        if self.demo_start && (self.app.session.path.is_some() || self.app.session.is_dirty()) {
            self.demo_start = false;
            self.persist = true;
        }
        // What a reload comes back to.
        if self.persist {
            // The app's monotonic clock: `ctx.input(|i| i.time)` is stale in a logic-only tick.
            persist::snapshot(&self.app.session, self.app.now(), 1.0);
        }
        api::set_info("gpu", json!({"compositor": self.app.gpu_adapter(), "viewerOnGpu": self.app.viewer_on_gpu()}));
        api::set_info("frameWorkers", frames::stats());
        // Settings ▸ Disk ▸ Disk Cache (frames in the Origin Private File System).
        let d = &self.app.session.prefs.disk;
        diskcache::configure(d.disk_cache_enabled, d.disk_cache_max_gb, storage::quota());
        api::set_info("diskCache", diskcache::stats());
        self.app.finish_ime_logic(ctx);
        self.app.close_path(ctx);
    }

    fn ui(&mut self, ui: &mut egui::Ui, frame: &mut eframe::Frame) {
        self.app.ui(ui, frame);
        // Render parts to download or retry, over the app.
        files::downloads_window(ui.ctx());
    }
}

/// The browser tab's title.
fn set_document_title(title: &str) {
    if let Some(doc) = web_sys::window().and_then(|w| w.document()) {
        doc.set_title(title);
    }
}

fn query() -> Option<web_sys::UrlSearchParams> {
    web_sys::window().and_then(|w| w.location().search().ok()).and_then(|s| web_sys::UrlSearchParams::new_with_str(&s).ok())
}

fn query_flag(name: &str) -> bool {
    query().is_some_and(|p| p.has(name))
}

fn query_value(name: &str) -> Option<String> {
    query().and_then(|p| p.get(name))
}

/// A session wired for the browser: media decoding from memory, expressions, scripting, Render
/// Queue export to downloads, settings in browser storage, renders and analyses in workers.
pub fn session() -> Session {
    let pool = Arc::new(effectcraft_media::MediaPool::new());
    files::note_pool(&pool);
    persist::register_media(&pool);
    // Picture-clock revisions kept beside indexed replacements come back with the media,
    // so a restored picture-clock edit is not stranded on bytes it cannot play.
    files::restore_priors();
    let mut session = Session {
        services: Arc::new(files::WebServices),
        footage: pool.clone(),
        importer: Some(Arc::new(files::WebImporter { pool })),
        expr: Some(Arc::new(effectcraft_expr::Expressions)),
        expr_check: Some(effectcraft_expr::check_syntax),
        // WebAssembly effect plug-ins render here too: the loader hook reads the plug-in's
        // bytes (from the file table, through the services), so Effect ▸ plug-ins and
        // `effect.plugins.install {path}` are not desktop-only.
        plugin_loader: effectcraft_plugin::wasm_available().then_some(effectcraft_plugin::loader as effectcraft_engine::PluginLoader),
        plugin_previewer: effectcraft_plugin::wasm_available().then_some(effectcraft_plugin::preview as effectcraft_engine::PluginPreviewer),
        exporter: Some(Arc::new(worker::WebExporter)),
        config: Some(Arc::new(persist::config())),
        offload: (!query_flag("noworkers")).then(|| {
            // Job workers render on a WebGPU device of their own (`?nogpuworkers`: their CPU).
            worker::set_job_worker_gpu(!query_flag("nogpuworkers"));
            Arc::new(worker::WorkerOffload) as Arc<dyn effectcraft_engine::offload::Offload>
        }),
        browser: Some(Arc::new(browse::WebBrowser)),
        storage: Some(Arc::new(storage::WebStorage)),
        // The device's memory hint feeds the cache budgets: without a reading they are the
        // fixed web budget (3.5 GB), which a phone cannot spare.
        sys_memory: browser_memory(),
        ..Default::default()
    };
    // ScriptUI panels (Window ▸ …, the Extensions manager) dispatch their clicks and their
    // scheduled tasks through the session too: without it a panel renders but every button on
    // it answers "scripting is not available in this build".
    effectcraft_host::script::install(&mut session);
    session
}

/// A string attribute of the navigator, read through JS reflection (web-sys has no bindings
/// for the ones the memory profile needs, and Safari's are the ones that matter).
fn navigator_string(prop: &str) -> String {
    web_sys::window()
        .and_then(|w| js_sys::Reflect::get(&w.navigator(), &js_sys::JsString::from(prop)).ok())
        .and_then(|v| v.as_string())
        .unwrap_or_default()
}

/// A number attribute of the navigator through JS reflection (`None`: missing, as on desktop).
fn navigator_number(prop: &str) -> Option<f64> {
    web_sys::window()
        .and_then(|w| js_sys::Reflect::get(&w.navigator(), &js_sys::JsString::from(prop)).ok())
        .and_then(|v| v.as_f64())
        .filter(|v| *v > 0.0)
}

/// Whether the page runs in Safari on iPhone/iPad: iOS kills web pages the most eagerly, and
/// a home-screen web app is kept alive beside everything else, so it gets the tightest
/// budget. iPadOS 13+ reports a Mac user agent, so touch points tell them apart.
fn is_ios() -> bool {
    let ua = navigator_string("userAgent").to_ascii_lowercase();
    if ua.contains("iphone") || ua.contains("ipod") || ua.contains("ipad") {
        return true;
    }
    ua.contains("macintosh") && navigator_number("maxTouchPoints").is_some_and(|t| t > 1.0)
}

/// Whether the page is the home-screen web app (Safari's `navigator.standalone`).
fn is_home_screen_app() -> bool {
    web_sys::window().is_some_and(|w| {
        js_sys::Reflect::get(&w.navigator(), &js_sys::JsString::from("standalone"))
            .ok()
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
    })
}

/// The browser's device-memory hint (`navigator.deviceMemory`, in GB, capped at 8), read
/// through JS reflection: web-sys has no binding for it, and Safari does not report it at all.
fn device_memory_gb() -> Option<f64> {
    navigator_number("deviceMemory")
}

/// The memory reading the engine's cache budgets get in the browser, by device:
///
/// - **Safari on iPhone/iPad**: 1 GiB reading → an 858 MB cache budget. iOS kills web pages
///   more eagerly than any other browser, and reports no `deviceMemory`, so it gets its own
///   profile rather than the desktop-class one.
/// - **The home-screen web app** (added to the iPhone's home screen): 0.75 GiB reading → a
///   614 MB budget. The system keeps it alive beside every other app, so it is the most
///   memory-tight place the app runs.
/// - **Other browsers**: from `deviceMemory` (a fraction of the device's RAM), capped so the
///   budget never passes 1.2 GB (a 1.5 GiB reading); unknown devices get that cap too, not
///   the old fixed 3.5 GB web budget.
///
/// `available` = total, so only the budget scales — the low-memory halving stays for a
/// genuine low-memory episode, which a page cannot see.
fn browser_memory() -> Option<effectcraft_engine::sysinfo::SysMemory> {
    const CACHE_CAP: f64 = 1.5 * (1u64 << 30) as f64; // the reading whose 80% budget is 1.2 GB
    const IOS_READING: f64 = (1u64 << 30) as f64; // an 858 MB budget
    const HOME_SCREEN_READING: f64 = 0.75 * (1u64 << 30) as f64; // a 614 MB budget
    let total = if is_home_screen_app() {
        HOME_SCREEN_READING
    } else if is_ios() {
        IOS_READING
    } else {
        match device_memory_gb() {
            Some(gb) => (gb * 0.6 * (1u64 << 30) as f64).min(CACHE_CAP),
            None => CACHE_CAP,
        }
    } as u64;
    Some(effectcraft_engine::sysinfo::SysMemory { total, available: total })
}

/// The frame workers a device can afford: each holds a WebGPU device and its buffers, so a
/// memory-constrained device starts one, and a roomy one two, as before. The home-screen web
/// app starts none: its frames render on the page's thread, which costs the least memory of
/// all and is what keeps it alive on the iPhone. `?frameworkers` / `?noworkers` still win.
fn default_frame_workers() -> usize {
    if is_home_screen_app() {
        return 0;
    }
    if is_ios() {
        return 1;
    }
    match device_memory_gb() {
        Some(gb) if gb <= 4.0 => 1,
        _ => 2,
    }
}

/// The page's Rebound File Manager takes over the app's Open / Import / Save dialogs when it
/// provides the hook: like the Android port, its Files window *is* the app's file dialog, and
/// it does the work itself through the engine commands.
fn route_to_fm(mode: &str, name: Option<&str>) -> bool {
    let Some(window) = web_sys::window() else { return false };
    let route = js_sys::Reflect::get(&window, &JsValue::from_str("openFileManagerRoute"));
    let Ok(route) = route else { return false };
    let Ok(route) = route.dyn_into::<js_sys::Function>() else { return false };
    let call = match name {
        Some(n) => route.call2(&window, &JsValue::from_str(mode), &JsValue::from_str(n)),
        None => route.call1(&window, &JsValue::from_str(mode)),
    };
    call.map(|v| v.is_truthy()).unwrap_or(false)
}

/// Browser file pickers in place of the desktop's file dialogs.
fn install_hooks(app: &mut EffectcraftApp) {
    app.hooks.pick_files = Some(Box::new(|exts: &[&str]| {
        if route_to_fm("open", None) {
            return Vec::new();
        }
        let accept = exts.iter().map(|e| format!(".{e}")).collect::<Vec<_>>().join(",");
        if let Err(e) = files::pick(&accept, true, |paths| post(move |app| open_or_import(app, paths))) {
            log::warn!("file picker: {e:?}");
        }
        // the import happens when the browser hands over the files
        Vec::new()
    }));
    app.hooks.pick_open_project = Some(Box::new(|| {
        if route_to_fm("openProject", None) {
            return None;
        }
        if let Err(e) = files::pick(".ecproj", false, |paths| post(move |app| open_or_import(app, paths))) {
            log::warn!("file picker: {e:?}");
        }
        None
    }));
    // Saving downloads the file: the chosen name is all a "save dialog" needs. A project (Save As,
    // Save a Copy) asks for the name, starting from the open project's (#2788): without asking,
    // Save As would replace the open project's file; Cancel cancels. A name that is already in
    // browser storage asks before replacing it, as the desktop's save dialogs do. When the page's
    // Rebound File Manager takes the dialog, it runs the save from its own Save Here button.
    app.hooks.pick_save = Some(Box::new(|name: &str| {
        if route_to_fm("save", Some(name)) {
            return None;
        }
        let name = if name.is_empty() { "Untitled Project.ecproj" } else { name };
        if !std::path::Path::new(name).extension().is_some_and(|e| e.eq_ignore_ascii_case("ecproj") || e.eq_ignore_ascii_case("ecprojx")) {
            return Some(files::path_for(name));
        }
        let window = web_sys::window()?;
        let typed = window.prompt_with_message_and_default("Save project as:", name).ok().flatten();
        let typed = crate::store::typed_save_name(name, typed)?;
        let path = files::path_for(&typed);
        if files::get(&path).is_some() && !window.confirm_with_message(&format!("{typed} already exists. Replace it?")).unwrap_or(false) {
            return None;
        }
        Some(path)
    }));
    app.hooks.audio_device = Some(Box::new(audio::open));
    app.hooks.audio_devices = Some(Box::new(|| vec!["Browser default output".into()]));
}

/// Rebound's crash report: a captured panic is written into browser storage as the
/// "EffectCraft Crash & Diagnostic Report", and the mod's diagnostics download it as
/// `EffectCraft_crash_log.txt` — the Android port's system, on the web shell.
fn install_panic_report() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let mut report = String::new();
        report.push_str("========================================\n");
        report.push_str("EffectCraft Crash & Diagnostic Report\n");
        report.push_str("========================================\n");
        report.push_str("platform: web\n");
        report.push_str(&format!("time: {}\n", js_sys::Date::new_0().to_iso_string()));
        report.push_str("engine: EffectCraft (the web build of the same engine Rebound ships)\n");
        report.push_str("--- LAST CAPTURED CRASH / PANIC ---\n");
        report.push_str(&format!("{info}\n"));
        if let Some(window) = web_sys::window()
          && let Ok(Some(storage)) = window.local_storage()
          && let Err(e) = storage.set_item("ec_last_panic_report", &report) {
            log::warn!("crash report: {e:?}");
        }
        default_hook(info);
    }));
}

/// Entry point (called by the page's bootstrap script once the wasm module is instantiated).
#[wasm_bindgen]
pub async fn start(canvas_id: String) -> Result<(), JsValue> {
    install_panic_report();
    eframe::WebLogger::init(log::LevelFilter::Info).ok();
    // Match System follows `?lang=` in the address, then the browser's languages; a language
    // chosen in Settings still wins.
    let navigator = web_sys::window().map(|w| w.navigator());
    let browser = navigator.iter().flat_map(|n| n.languages().iter().filter_map(|v| v.as_string()).collect::<Vec<_>>());
    effectcraft_ui_egui::i18n::set_system_locales(query_value("lang"), browser.collect());
    let doc = web_sys::window().and_then(|w| w.document()).ok_or("no document")?;
    let canvas: web_sys::HtmlCanvasElement = doc.get_element_by_id(&canvas_id).ok_or("no canvas")?.dyn_into()?;
    install_canvas_shortcuts(&canvas);
    let empty = query_flag("empty");
    let home = query_flag("home");
    // Browser storage: settings, recent projects, imported media, saved projects, auto-saves and
    // the last session come back.
    // Monotonic (performance.now) rather than the wall clock: a system-time jump must not turn
    // the storage-load report negative or huge.
    let t0 = web_time::Instant::now();
    let stored = match persist::load(&query_value("storage").unwrap_or_default()).await {
        Ok(n) => n,
        Err(e) => {
            log::warn!("browser storage unavailable: {e}");
            0
        }
    };
    api::set_info("storage", json!({"backend": persist::backend(), "entries": stored, "loadMs": t0.elapsed().as_secs_f64() * 1000.0}));
    audio::install_unlock();
    // `./effectcraft-config.json`: what to open on load.
    // `?empty` and `?demo` decide by themselves, so they skip the request.
    let startup = if empty || query_flag("demo") { Startup::default() } else { config_file::startup().await };
    // An explicit `"demo"` start leaves the saved session alone until the user opens or edits something.
    let keep_session = !empty && startup.keeps_session();
    browse::restore();
    diskcache::init();
    storage::refresh();
    let runner = eframe::WebRunner::new();
    runner
        .start(
            canvas,
            eframe::WebOptions::default(),
            Box::new(move |cc| {
                effectcraft_ui_egui::framework::install_headless(&cc.egui_ctx);
                EffectcraftApp::install_ime_reset_hooks(&cc.egui_ctx);
                CTX.with(|c| *c.borrow_mut() = Some(cc.egui_ctx.clone()));
                // The page owns this shared presentation device; worker devices retain their
                // separate owned-device handlers. No browser error-scope future is blocked on.
                let gpu_failures = effectcraft_ui_egui::gpu_failure::GpuFailureBridge::new(&cc.egui_ctx);
                if let Some(rs) = &cc.wgpu_render_state {
                    let errors = gpu_failures.clone();
                    rs.device.on_uncaptured_error(Arc::new(move |error| {
                        let message = format!("uncaptured GPU error: {error}");
                        if errors.report(&message, false) {
                            log::error!("{message}");
                        }
                    }));
                    // The canvas can't present any more (#225): the page says so over it and
                    // offers a reload, which brings the session back when browser storage keeps it.
                    let lost = gpu_failures.clone();
                    let kept = keep_session && persist::backend() != "memory";
                    rs.device.set_device_lost_callback(move |reason, message| {
                        let message = format!("GPU device lost ({reason:?}): {message}");
                        lost.report(&message, true);
                        show_device_lost(&message, kept);
                    });
                }
                let mut session = session();
                session.load_settings();
                // Scripts in Scripts/Startup run before a project opens.
                let _ = session.execute("file.runStartupScripts", json!({}));
                let recovery = session.begin_recovery();
                // `?empty`: a blank project; `?demo`: the demo project; otherwise what the config's
                // `startup` says (default: the last visit's project, the demo on a first visit).
                let demo = query_flag("demo");
                let restored = !empty && !demo && startup.restores() && persist::restore(&mut session);
                if !restored && !empty && (demo || startup.demo_when_nothing_restored()) {
                    let _ = session.execute("file.openDemoProject", json!({}));
                }
                api::set_info("restored", json!(restored));
                // The ScriptUI panels open on the last visit open again.
                let _ = session.execute("window.restoreScriptPanels", json!({}));
                // Before the first tick can reload anything: which paths the restored
                // project plays on the picture clock (the importer refuses indexed-only
                // installs that would strand them), and the kept revision they need.
                files::note_picture_paths(&session.project);
                files::reconcile_accepted(&session.project);
                let mut app = EffectcraftApp::new(session);
                app.set_gpu_failure_bridge(gpu_failures);
                app.ui.start_screen = home;
                if let Some(r) = recovery.filter(|r| !restored && r.autosave.is_some()) {
                    app.offer_recovery(r);
                }
                install_hooks(&mut app);
                // Viewer frames render in frame workers (`?frameworkers=N`, 0 or `?noworkers`:
                // on the page's thread), each on its own WebGPU device where the browser has
                // WebGPU in workers (`?nogpuworkers`: their CPU).
                let n = if query_flag("noworkers") { 0 } else { query_value("frameworkers").and_then(|v| v.parse().ok()).unwrap_or_else(default_frame_workers).min(8) };
                if n > 0 {
                    app.frames.set_remote(Some(Arc::new(frames::WebFrames::start(n, !query_flag("nogpuworkers")))));
                }
                // Disk-cache entries name the accepted source the workers decoded, not a
                // deferred replacement in the table.
                app.frames.set_virtual_id(Arc::new(files::source_identity));
                let (tx, rx) = std::sync::mpsc::channel();
                api::set_sender(tx);
                app = app.with_control(rx);
                let backend = cc.wgpu_render_state.as_ref().map(|rs| format!("{:?}", rs.adapter.get_info().backend));
                api::set_info("backend", json!(backend));
                Ok(Box::new(WebApp { app, persist: keep_session, demo_start: !empty && !keep_session, document_title: String::new() }))
            }),
        )
        .await?;
    // Hide the loading message once the app runs.
    if let Some(el) = doc.get_element_by_id("loading") {
        el.remove();
    }
    Ok(())
}
