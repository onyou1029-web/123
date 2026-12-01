const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

io.on('connection', (socket) => {
  console.log('플레이어 접속함:', socket.id);

  socket.on('playerMove', (data) => {
    socket.broadcast.emit('playerMove', { id: socket.id, ...data });
  });

  socket.on('disconnect', () => {
    console.log('플레이어 나감:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`서버 실행 중 (포트: ${PORT})`);
});
