FROM node:24-slim
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY client ./client
ENV SITE_URL=https://zechyrunes.xyz NODE_ENV=production PORT=8080 DATA_PATH=/data/zechy.json
EXPOSE 8080
CMD ["node", "--max-old-space-size=220", "server/index.js"]
