//! The Mod overlay: a floating button and its tools (extensions, keyboard, mouse pad, UI scale).
//!
//! [`show`] runs last in a pass, on `egui::Order::Foreground` layers, so the Mod button and its
//! panels float over the app. Everything goes through the engine's commands (`file.scripts.list`,
//! `window.scriptPanel`, `script.settings.*`) like any other frontend gesture, and the keyboard
//! and the mouse pad inject their input through the same queue the control channel uses
//! ([`EffectcraftApp::synthetic`]), so egui receives it as a real gesture (one pointer step per
//! frame, press → moves → release).

use egui::{Align2, Area, Button, Color32, Event, Frame, Id, Key, Modifiers, Order, Pos2, PointerButton, Sense, Stroke, StrokeKind, TextEdit, Vec2, Window, vec2};
use serde_json::json;

use crate::EffectcraftApp;

/// The blue of the Mod button (the app's own link blue, `#2d8ceb`).
const BLUE: Color32 = Color32::from_rgb(0x2d, 0x8c, 0xeb);
const BLUE_HOVER: Color32 = Color32::from_rgb(0x4a, 0xa0, 0xf5);
/// The Mod overlay's remembered settings live in scripts' `app.settings` (`script.settings.*`),
/// under this section.
const SECTION: &str = "mod";
/// The settings-store folder the extensions (ScriptUI panels) are created in, as the engine's
/// `Install ScriptUI Panel` uses.
const PANELS_DIR: &str = "Scripts/ScriptUI Panels";
const BUTTON_SIZE: Vec2 = Vec2::splat(56.0);
/// UI scale steps of the dpi button: the interface smaller, at its normal size, or larger.
const ZOOMS: [(&str, f32); 3] = [("Small", 0.8), ("Normal", 1.0), ("Large", 1.3)];

/// The prompt the extensions menu copies, to give to an AI with what the extension should do.
const AI_PROMPT: &str = "Write an EffectCraft extension: a ScriptUI panel script in the After Effects \
scripting language (JSX), which EffectCraft runs unchanged.\n\n\
What it should do: <describe the extension here>\n\n\
Requirements:\n\
- One self-contained .jsx file that opens a ScriptUI panel: var win = new Window(\"palette\", \"Title\"); … win.show();\n\
- Use the EffectCraft object model like After Effects' scripting API: app.project, \
app.beginUndoGroup / app.endUndoGroup, comps and layers (comp.layers.addSolid(…)), properties \
(layer.property(\"ADBE Transform Group\").property(\"ADBE Position\").setValue(…)), effects \
(layer.Effects.addProperty(\"ADBE Gaussian Blur 2\").property(\"Blurriness\").setValue(20)), \
keyframes, masks, text and expressions.\n\
- No network access, no external files, no #include.\n\
- Keep the panel small and useful; every button on it should work.\n\n\
Return only the full script code.";

/// One ScriptUI panel (an extension) of `file.scripts.list`.
struct Extension {
    name: String,
    /// Created or installed by the person, so it can be removed here.
    installed: bool,
}

/// Which of the mod column's buttons was pressed.
#[derive(Clone, Copy, PartialEq)]
enum Toggle {
    Extensions,
    Keyboard,
    Pad,
    Dpi,
}

#[derive(Default)]
pub(crate) struct State {
    /// The Mod button's place and the UI scale were read once from the settings.
    ready: bool,
    /// The Mod button's place, in screen points.
    pos: Pos2,
    /// The column of buttons to the Mod button's right is open.
    menu_open: bool,
    extensions_open: bool,
    keyboard_open: bool,
    pad_open: bool,
    dpi_open: bool,
    /// The UI scale (a zoom factor; 1.0 = the interface's normal size).
    zoom: f32,
    /// The scale applied to the context last, so it is set only when it changes.
    applied_zoom: f32,
    /// The extensions, re-listed when their window opens and after a change.
    extensions: Vec<Extension>,
    extensions_stale: bool,
    creator_name: String,
    creator_code: String,
    /// The mouse pad's virtual pointer, in screen points (`None` until first used).
    pad_cursor: Option<Pos2>,
    /// The mouse pad's Drag mode holds the left button down over moves until clicked again.
    drag_mode: bool,
    /// A left press the Drag mode injected whose release is still to come.
    pad_held: bool,
    /// The keyboard's Shift: the next letters type uppercase.
    shift: bool,
}

/// The keyboard's rows.
const NUMBER_ROW: &[char] = &['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const TOP_ROW: &[char] = &['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
const HOME_ROW: &[char] = &['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'];
const BOTTOM_ROW: &[char] = &['z', 'x', 'c', 'v', 'b', 'n', 'm'];

/// Draw the whole overlay for one pass.
pub(crate) fn show(app: &mut EffectcraftApp, ctx: &egui::Context) {
    // On the web the page's Mod overlay (mod/overlay.js) is the front end, so the app itself
    // stays clean; the desktop build keeps this in-app overlay.
    if cfg!(target_arch = "wasm32") {
        return;
    }
    let screen = ctx.content_rect();
    if !app.mod_overlay.ready {
        load(app, screen);
    }
    apply_zoom(app, ctx);
    mod_button(app, ctx);
    if app.mod_overlay.menu_open {
        mod_menu(app, ctx);
    }
    if app.mod_overlay.extensions_open {
        extensions_window(app, ctx);
    }
    if app.mod_overlay.keyboard_open {
        keyboard_window(app, ctx);
    }
    if app.mod_overlay.pad_open {
        pad_window(app, ctx);
    }
    if app.mod_overlay.dpi_open {
        dpi_window(app, ctx);
    }
    pad_cursor_marker(app, ctx);
}

/// The Mod button's place and the UI scale, once, from the settings (a missing one is a default).
fn load(app: &mut EffectcraftApp, screen: egui::Rect) {
    let pos = get_setting(app, "pos").and_then(|v| parse_pos(&v));
    let zoom = get_setting(app, "zoom").and_then(|v| v.trim().parse::<f32>().ok()).filter(|z| *z > 0.1 && *z < 5.0);
    let s = &mut app.mod_overlay;
    s.pos = pos.unwrap_or(screen.max - vec2(84.0, 84.0));
    s.zoom = zoom.unwrap_or(1.0);
    s.ready = true;
}

fn get_setting(app: &mut EffectcraftApp, key: &str) -> Option<String> {
    let v = app.session.execute("script.settings.get", json!({"section": SECTION, "key": key})).ok()?;
    v["have"].as_bool()?.then(|| v["value"].as_str().unwrap_or_default().to_string())
}

fn save_setting(app: &mut EffectcraftApp, key: &str, value: &str) {
    let _ = app.session.execute("script.settings.save", json!({"section": SECTION, "key": key, "value": value}));
}

fn parse_pos(text: &str) -> Option<Pos2> {
    let (x, y) = text.split_once(' ')?;
    Some(Pos2::new(x.trim().parse().ok()?, y.trim().parse().ok()?))
}

/// The dpi scale, applied to the context when it changes (egui takes it at the next pass).
fn apply_zoom(app: &mut EffectcraftApp, ctx: &egui::Context) {
    let s = &mut app.mod_overlay;
    if (s.applied_zoom - s.zoom).abs() > f32::EPSILON {
        ctx.set_zoom_factor(s.zoom);
        s.applied_zoom = s.zoom;
    }
}

/// The floating blue "mod" button: drag moves it, a tap opens or closes its column of buttons.
fn mod_button(app: &mut EffectcraftApp, ctx: &egui::Context) {
    let screen = ctx.content_rect();
    app.mod_overlay.pos.x = app.mod_overlay.pos.x.clamp(screen.min.x, (screen.max.x - BUTTON_SIZE.x).max(screen.min.x));
    app.mod_overlay.pos.y = app.mod_overlay.pos.y.clamp(screen.min.y, (screen.max.y - BUTTON_SIZE.y).max(screen.min.y));
    let at = app.mod_overlay.pos;
    Area::new(Id::unique("mod-button")).order(Order::Foreground).fixed_pos(at).movable(false).show(ctx, |ui| {
        let (rect, resp) = ui.allocate_exact_size(BUTTON_SIZE, Sense::click_and_drag());
        let fill = if resp.hovered() || resp.dragged() { BLUE_HOVER } else { BLUE };
        ui.painter().circle_filled(rect.center(), BUTTON_SIZE.x / 2.0, fill);
        ui.painter().text(rect.center(), Align2::CENTER_CENTER, "mod", crate::theme::Tokens::ui(15.0), Color32::WHITE);
        if resp.dragged() {
            app.mod_overlay.pos += resp.drag_delta();
        }
        if resp.clicked() {
            app.mod_overlay.menu_open = !app.mod_overlay.menu_open;
        }
        if resp.drag_stopped() {
            let p = app.mod_overlay.pos;
            save_setting(app, "pos", &format!("{:.1} {:.1}", p.x, p.y));
        }
    });
}

/// The column of buttons to the Mod button's right: exc, key, pad and dpi.
fn mod_menu(app: &mut EffectcraftApp, ctx: &egui::Context) {
    let t = app.tokens;
    let at = app.mod_overlay.pos + vec2(BUTTON_SIZE.x + 6.0, 0.0);
    Area::new(Id::unique("mod-menu")).order(Order::Foreground).fixed_pos(at).movable(false).show(ctx, |ui| {
        ui.vertical(|ui| {
            ui.spacing_mut().item_spacing.y = 4.0;
            for (label, which) in [("exc", Toggle::Extensions), ("key", Toggle::Keyboard), ("pad", Toggle::Pad), ("dpi", Toggle::Dpi)] {
                let b = ui.add_sized(vec2(64.0, 32.0), Button::new(label).fill(t.panel_bg));
                if b.clicked() {
                    toggle(app, ctx, which);
                }
            }
        });
    });
}

fn toggle(app: &mut EffectcraftApp, ctx: &egui::Context, which: Toggle) {
    let s = &mut app.mod_overlay;
    match which {
        Toggle::Extensions => {
            s.extensions_open = !s.extensions_open;
            if s.extensions_open {
                s.extensions_stale = true;
            }
        }
        Toggle::Keyboard => s.keyboard_open = !s.keyboard_open,
        Toggle::Pad => {
            s.pad_open = !s.pad_open;
            if !s.pad_open {
                release_held(app, ctx);
            }
        }
        Toggle::Dpi => s.dpi_open = !s.dpi_open,
    }
    ctx.request_repaint();
}

/// A script (an extension) failed or did something worth saying: a toast.
fn toast(app: &mut EffectcraftApp, message: impl Into<String>, error: bool) {
    use effectcraft_engine::Event;
    app.session.events.push(Event::Toast { message: message.into(), error });
}

// ---- extensions (exc) ----

/// The extensions window: the ScriptUI panels the app has, the AI prompt, and the creator.
fn extensions_window(app: &mut EffectcraftApp, ctx: &egui::Context) {
    if app.mod_overlay.extensions_stale {
        list_extensions(app);
        app.mod_overlay.extensions_stale = false;
    }
    let t = app.tokens;
    let mut acts: Vec<ExtAct> = vec![];
    let mut open = true;
    Window::new("Mod — Extensions").id(Id::unique("mod-extensions")).order(Order::Foreground).collapsible(false).open(&mut open).frame(Frame::window(&ctx.global_style()).fill(t.panel_bg)).show(ctx, |ui| {
        ui.set_min_width(340.0);
        ui.label("Extensions (ScriptUI panels):");
        ui.add_space(2.0);
        scroll_area(ui, 170.0, |ui| {
            for ext in app.mod_overlay.extensions.iter() {
                let name = ext.name.clone();
                let installed = ext.installed;
                ui.horizontal(|ui| {
                    if ui.add_sized(vec2(220.0, 24.0), Button::new(name.clone()).fill(t.field_bg)).clicked() {
                        acts.push(ExtAct::Open(name));
                    }
                    if installed && ui.add_sized(vec2(80.0, 24.0), Button::new("Remove").fill(t.field_bg)).clicked() {
                        acts.push(ExtAct::Uninstall(ext.name.clone()));
                    }
                });
            }
        });
        ui.add_space(6.0);
        ui.separator();
        ui.label("Create an extension with AI:");
        if ui.add_sized(vec2(220.0, 26.0), Button::new("Copy the AI prompt")).clicked() {
            ctx.copy_text(AI_PROMPT.to_string());
            toast(app, "The AI prompt is on the clipboard: paste it to an AI with what the extension should do.", false);
        }
        ui.add_space(2.0);
        ui.horizontal(|ui| {
            ui.label("Name:");
            ui.add(TextEdit::singleline(&mut app.mod_overlay.creator_name).hint_text("My Panel").desired_width(200.0));
        });
        ui.label("Paste the code the AI gave you:");
        scroll_area(ui, 170.0, |ui| {
            ui.add(TextEdit::multiline(&mut app.mod_overlay.creator_code).hint_text("The extension code (JSX)…").code_editor().desired_width(320.0));
        });
        ui.add_space(2.0);
        let name = app.mod_overlay.creator_name.trim().to_string();
        let code = app.mod_overlay.creator_code.clone();
        if ui.add_sized(vec2(120.0, 28.0), Button::new("Create")).clicked() {
            acts.push(ExtAct::Create(name, code));
        }
    });
    if !open {
        app.mod_overlay.extensions_open = false;
    }
    for act in acts {
        perform_ext(app, act);
    }
}

enum ExtAct {
    Open(String),
    Uninstall(String),
    Create(String, String),
}

fn scroll_area(ui: &mut egui::Ui, height: f32, body: impl FnOnce(&mut egui::Ui)) {
    egui::ScrollArea::vertical().max_height(height).auto_shrink([false, true]).show(ui, body);
}

/// The ScriptUI panels of `file.scripts.list` (the bundled ones and the created ones).
fn list_extensions(app: &mut EffectcraftApp) {
    let panels = app.session.execute("file.scripts.list", json!({})).ok().and_then(|v| {
        v.as_array().map(|a| {
            a.iter()
                .filter(|e| e["panel"].as_bool() == Some(true))
                .filter_map(|e| e["name"].as_str().map(|n| Extension { name: n.to_string(), installed: e["source"].as_str() == Some("installed") }))
                .collect::<Vec<_>>()
        })
    });
    if let Some(panels) = panels {
        app.mod_overlay.extensions = panels;
    }
}

fn perform_ext(app: &mut EffectcraftApp, act: ExtAct) {
    match act {
        ExtAct::Open(name) => {
            if let Err(e) = app.session.execute("window.scriptPanel", json!({"name": name})) {
                toast(app, format!("Cannot open {name}: {e}"), true);
            }
        }
        ExtAct::Uninstall(name) => {
            if let Err(e) = app.session.execute("file.uninstallScript", json!({"name": name})) {
                toast(app, format!("Cannot remove {name}: {e}"), true);
            } else {
                toast(app, format!("Removed extension {name}."), false);
                list_extensions(app);
            }
        }
        ExtAct::Create(name, code) => create_extension(app, &name, &code),
    }
}

/// Write the creator's code into the ScriptUI Panels folder of the settings store, where
/// `window.scriptPanel` runs it as a dockable panel (the same place Install ScriptUI Panel puts one).
fn create_extension(app: &mut EffectcraftApp, name: &str, code: &str) {
    if name.is_empty() || code.trim().is_empty() {
        toast(app, "Give the extension a name and paste its code.", true);
        return;
    }
    let name = if name.to_ascii_lowercase().ends_with(".jsx") || name.to_ascii_lowercase().ends_with(".js") {
        name.to_string()
    } else {
        format!("{name}.jsx")
    };
    if name.contains(['/', '\\', ':', '\0']) {
        toast(app, format!("{name} is not a file name."), true);
        return;
    }
    let Some(cfg) = app.session.config.clone() else {
        toast(app, "EffectCraft has no settings folder to create extensions in.", true);
        return;
    };
    match cfg.write(&format!("{PANELS_DIR}/{name}"), code) {
        Ok(()) => {
            app.session.scripts_changed();
            toast(app, format!("Created extension {name}: it opens from the Mod extensions list and the Window menu."), false);
            let s = &mut app.mod_overlay;
            s.creator_name.clear();
            s.creator_code.clear();
            s.extensions_stale = true;
        }
        Err(e) => toast(app, format!("Cannot create {name}: {e}"), true),
    }
}

// ---- virtual keyboard (key) ----

/// The floating keyboard: its buttons type into the focused text field through the synthetic
/// input queue.
fn keyboard_window(app: &mut EffectcraftApp, ctx: &egui::Context) {
    let t = app.tokens;
    let rows = [NUMBER_ROW, TOP_ROW, HOME_ROW, BOTTOM_ROW];
    let mut open = true;
    Window::new("Mod Keyboard").id(Id::unique("mod-keyboard")).order(Order::Foreground).collapsible(false).open(&mut open).frame(Frame::window(&ctx.global_style()).fill(t.panel_bg)).show(ctx, |ui| {
        ui.spacing_mut().item_spacing.x = 3.0;
        for (index, row) in rows.iter().enumerate() {
            ui.horizontal(|ui| {
                if index == 3 && ui.add_sized(vec2(34.0, 28.0), toggle_button("⇧", app.mod_overlay.shift, t.accent)).clicked() {
                    app.mod_overlay.shift = !app.mod_overlay.shift;
                }
                for ch in row.iter().copied() {
                    if ui.add_sized(vec2(26.0, 28.0), Button::new(letter(ch, app.mod_overlay.shift)).fill(t.field_bg)).clicked() {
                        send_text(app, ctx, &letter(ch, app.mod_overlay.shift));
                    }
                }
            });
        }
        ui.horizontal(|ui| {
            if ui.add_sized(vec2(120.0, 28.0), Button::new("Space").fill(t.field_bg)).clicked() {
                send_text(app, ctx, " ");
            }
            if ui.add_sized(vec2(44.0, 28.0), Button::new("↵").fill(t.field_bg)).clicked() {
                send_key(app, ctx, Key::Enter);
            }
            if ui.add_sized(vec2(34.0, 28.0), Button::new("⌫").fill(t.field_bg)).clicked() {
                send_key(app, ctx, Key::Backspace);
            }
            if ui.add_sized(vec2(28.0, 28.0), Button::new("←").fill(t.field_bg)).clicked() {
                send_key(app, ctx, Key::ArrowLeft);
            }
            if ui.add_sized(vec2(28.0, 28.0), Button::new("→").fill(t.field_bg)).clicked() {
                send_key(app, ctx, Key::ArrowRight);
            }
        });
    });
    if !open {
        app.mod_overlay.keyboard_open = false;
    }
}

/// A key-cap button that is lit when `on`.
fn toggle_button(label: &str, on: bool, accent: Color32) -> Button<'static> {
    if on {
        Button::new(label.to_string()).fill(accent)
    } else {
        Button::new(label.to_string())
    }
}

fn letter(ch: char, shift: bool) -> String {
    if shift { ch.to_ascii_uppercase().to_string() } else { ch.to_string() }
}

/// Typed text into the synthetic queue (a text field takes it at the next pass).
fn send_text(app: &mut EffectcraftApp, ctx: &egui::Context, text: &str) {
    app.synthetic.push(Event::Text(text.to_string()));
    app.want_paint = true;
    ctx.request_repaint();
}

/// A key press and its release into the synthetic queue.
fn send_key(app: &mut EffectcraftApp, ctx: &egui::Context, key: Key) {
    app.synthetic.push(Event::Key { key, physical_key: None, pressed: true, repeat: false, modifiers: Modifiers::NONE });
    app.synthetic.push(Event::Key { key, physical_key: None, pressed: false, repeat: false, modifiers: Modifiers::NONE });
    app.want_paint = true;
    ctx.request_repaint();
}

// ---- virtual mouse pad (pad) ----

/// The floating mouse pad: the pad moves the virtual pointer, a tap on it clicks, and the L, R,
/// Drag and UI buttons click, drag and right-click with it.
fn pad_window(app: &mut EffectcraftApp, ctx: &egui::Context) {
    let t = app.tokens;
    let mut open = true;
    Window::new("Mod Mouse").id(Id::unique("mod-pad")).order(Order::Foreground).collapsible(false).open(&mut open).frame(Frame::window(&ctx.global_style()).fill(t.panel_bg)).show(ctx, |ui| {
        ui.label("Move on the pad to move the pointer; tap the pad to click.");
        let (rect, resp) = ui.allocate_exact_size(vec2(220.0, 140.0), Sense::click_and_drag());
        ui.painter().rect_filled(rect, t.radius_sm, t.field_bg);
        ui.painter().rect_stroke(rect, t.radius_sm, Stroke::new(1.0, t.field_border), StrokeKind::Inside);
        if resp.dragged() {
            move_cursor(app, ctx, resp.drag_delta());
        }
        if resp.clicked() {
            click(app, ctx, PointerButton::Primary, false);
        }
        ui.add_space(4.0);
        ui.horizontal(|ui| {
            let held = app.mod_overlay.pad_held;
            let drag = app.mod_overlay.drag_mode;
            if ui.add_sized(vec2(40.0, 30.0), toggle_button("L", held, t.accent)).clicked() {
                left_button(app, ctx);
            }
            if ui.add_sized(vec2(40.0, 30.0), Button::new("R").fill(t.field_bg)).clicked() {
                click(app, ctx, PointerButton::Secondary, false);
            }
            if ui.add_sized(vec2(64.0, 30.0), toggle_button("Drag", drag, t.accent)).clicked() {
                let s = &mut app.mod_overlay;
                s.drag_mode = !s.drag_mode;
                if !s.drag_mode {
                    release_held(app, ctx);
                }
            }
            if ui.add_sized(vec2(40.0, 30.0), Button::new("UI").fill(t.field_bg)).clicked() {
                click(app, ctx, PointerButton::Primary, false);
            }
        });
        if app.mod_overlay.pad_held {
            ui.label("Dragging: the left button is down. Click L again to release.");
        }
    });
    if !open {
        app.mod_overlay.pad_open = false;
        release_held(app, ctx);
    }
}

/// The pointer's place: where it is, or the screen's centre.
fn cursor_of(app: &EffectcraftApp, screen: egui::Rect) -> Pos2 {
    app.mod_overlay.pad_cursor.unwrap_or_else(|| screen.center())
}

fn move_cursor(app: &mut EffectcraftApp, ctx: &egui::Context, delta: Vec2) {
    let screen = ctx.content_rect();
    let s = &mut app.mod_overlay;
    let p = s.pad_cursor.get_or_insert_with(|| screen.center());
    *p += delta;
    app.synthetic.push(Event::PointerMoved(*p));
    app.want_paint = true;
    ctx.request_repaint();
}

/// Click `button` at the pointer: press and release into the synthetic queue, or with Drag's
/// `hold` only the press (the release comes later, [`release_held`]).
fn click(app: &mut EffectcraftApp, ctx: &egui::Context, button: PointerButton, hold: bool) {
    let pos = cursor_of(app, ctx.content_rect());
    app.synthetic.push(Event::PointerButton { pos, button, pressed: true, modifiers: Modifiers::NONE });
    if !hold {
        app.synthetic.push(Event::PointerButton { pos, button, pressed: false, modifiers: Modifiers::NONE });
    }
    app.want_paint = true;
    ctx.request_repaint();
}

/// The pad's L button: with Drag on, the first click presses and holds, the second releases;
/// without it, a plain click.
fn left_button(app: &mut EffectcraftApp, ctx: &egui::Context) {
    let s = &mut app.mod_overlay;
    if s.drag_mode && !s.pad_held {
        s.pad_held = true;
        click(app, ctx, PointerButton::Primary, true);
    } else {
        if s.pad_held {
            s.pad_held = false;
        }
        click(app, ctx, PointerButton::Primary, false);
    }
}

/// The Drag mode's held left button goes up (the pad closed, Drag turned off, or L clicked again).
fn release_held(app: &mut EffectcraftApp, ctx: &egui::Context) {
    let held = app.mod_overlay.pad_held;
    if held {
        app.mod_overlay.pad_held = false;
        click(app, ctx, PointerButton::Primary, false);
    }
}

/// The virtual pointer, drawn over everything (the layer takes no input).
fn pad_cursor_marker(app: &EffectcraftApp, ctx: &egui::Context) {
    let Some(pos) = app.mod_overlay.pad_cursor else { return };
    let p = ctx.layer_painter(egui::LayerId::new(Order::Foreground, Id::unique("mod-cursor")));
    p.circle_stroke(pos, 9.0, Stroke::new(2.0, Color32::WHITE));
    p.circle_stroke(pos, 9.0, Stroke::new(1.0, Color32::BLACK));
    p.circle_filled(pos, 2.0, Color32::WHITE);
}

// ---- UI scale (dpi) ----

/// The UI scale window: the interface smaller, normal or larger, remembered between sessions.
fn dpi_window(app: &mut EffectcraftApp, ctx: &egui::Context) {
    let t = app.tokens;
    let mut open = true;
    Window::new("Mod UI Scale").id(Id::unique("mod-dpi")).order(Order::Foreground).collapsible(false).open(&mut open).frame(Frame::window(&ctx.global_style()).fill(t.panel_bg)).show(ctx, |ui| {
        ui.label("Make the interface bigger or smaller:");
        ui.add_space(4.0);
        ui.horizontal(|ui| {
            let current = app.mod_overlay.zoom;
            for (label, zoom) in ZOOMS {
                let on = (current - zoom).abs() < 0.01;
                if ui.add_sized(vec2(76.0, 30.0), toggle_button(label, on, t.accent)).clicked() {
                    app.mod_overlay.zoom = zoom;
                    save_setting(app, "zoom", &zoom.to_string());
                }
            }
        });
        ui.add_space(2.0);
        ui.label(format!("{} % of the interface's normal size", (app.mod_overlay.zoom * 100.0).round() as i32));
    });
    if !open {
        app.mod_overlay.dpi_open = false;
    }
}
