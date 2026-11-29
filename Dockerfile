FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY bin/ ./bin/
COPY src/ ./src/

ENV EYEDOM_HOST=127.0.0.1
ENV EYEDOM_PORT=4789

ENTRYPOINT ["node", "bin/eyedom.js", "mcp"]
