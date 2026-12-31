FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# The identity API is the `api` service in the parent compose file (container port 8000).
ENV API_PROXY_TARGET=http://api:8000
EXPOSE 18032

CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "18032"]
