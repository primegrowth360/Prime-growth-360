# Build from the repository root (the web app uses the desktop app's render engine):
#   docker build -f reel-studio-web/Dockerfile -t prime-reel-web .
FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    DATA_DIR=/data \
    PORT=3000 \
    FONTS_DIR=/srv/reel-studio-desktop/assets/fonts

WORKDIR /srv

# Render engine: only runtime deps (Anthropic SDK, ffmpeg-static, ffprobe-static). Electron is a dev dep and is skipped.
COPY reel-studio-desktop/package.json reel-studio-desktop/package-lock.json reel-studio-desktop/
RUN cd reel-studio-desktop && npm ci --omit=dev && npm cache clean --force \
 && rm -rf node_modules/ffprobe-static/bin/darwin node_modules/ffprobe-static/bin/win32

COPY reel-studio-web/package.json reel-studio-web/package-lock.json reel-studio-web/
RUN cd reel-studio-web && npm ci --omit=dev && npm cache clean --force

COPY reel-studio-desktop/src reel-studio-desktop/src
COPY reel-studio-desktop/assets/fonts reel-studio-desktop/assets/fonts
COPY reel-studio-web/server.js reel-studio-web/
COPY reel-studio-web/lib reel-studio-web/lib
COPY reel-studio-web/public reel-studio-web/public

RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
WORKDIR /srv/reel-studio-web
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
