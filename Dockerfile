FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
# root で起動し、server.js が /data の持ち主を直してから一般ユーザー node (uid 1000) に切り替える
ENV DATABASE_PATH=/data/salon.db PORT=3000 APP_UID=1000
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 3000
CMD ["node", "--no-warnings", "src/server.js"]
