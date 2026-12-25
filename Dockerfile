# EffectCraft in the browser: the official prebuilt web app (32 MB), served statically, with the
# page's Mod overlay (mod/index.html + mod/overlay.js) laid over it.
#
# This is the fast fallback while the Actions build of this checkout is being optimized
# (web.yml builds the real app and commits it at the top level, but unoptimized it is over the
# publisher's 100 MB limit). Delete this Dockerfile once the optimized build is committed and
# the publisher serves that directly.

FROM nginx:1.29-alpine AS runtime
RUN apk add --no-cache curl unzip \
 && curl -fL https://github.com/storytold/effectcraft/releases/download/v0.27.0/effectcraft-web-0.27.0.zip -o /tmp/effectcraft-web.zip \
 && mkdir -p /tmp/effectcraft-web /srv/effectcraft \
 && unzip -q -o /tmp/effectcraft-web.zip -d /tmp/effectcraft-web \
 && html=$(find /tmp/effectcraft-web -name index.html | head -1) \
 && cp -R "$(dirname "$html")"/. /srv/effectcraft/ \
 && rm -rf /tmp/effectcraft-web /tmp/effectcraft-web.zip \
 && apk del curl unzip
COPY mod/index.html /srv/effectcraft/index.html
COPY mod/overlay.js /srv/effectcraft/mod-overlay.js
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
