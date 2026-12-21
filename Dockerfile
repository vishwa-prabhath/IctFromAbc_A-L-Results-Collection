FROM node:24-alpine

WORKDIR /app
COPY . .

ENV PORT=3456 \
    HOST=0.0.0.0 \
    DATA_DIR=/data

EXPOSE 3456

CMD ["node", "server.mjs"]
