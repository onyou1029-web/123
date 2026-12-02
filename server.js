const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
  transports: ['websocket', 'polling'],
  pingInterval: 10000,
  pingTimeout: 5000
});

app.use(express.static(__dirname));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

let slots = { 1: null, 2: null };
let readyState = { 1: false, 2: false };
let customConfigs = { 1: null, 2: null };

function broadcastRoomStatus() {
  io.emit('roomStatus', {
    p1Connected: slots[1] !== null,
    p2Connected: slots[2] !== null,
    p1Ready: readyState[1],
    p2Ready: readyState[2]
  });
}

io.on('connection', (socket) => {
  let assignedRole = 0;

  if (!slots[1]) {
    slots[1] = socket.id;
    assignedRole = 1;
  } else if (!slots[2]) {
    slots[2] = socket.id;
    assignedRole = 2;
  }

  socket.emit('assignRole', { role: assignedRole });
  broadcastRoomStatus();

  socket.on('playerReady', (config) => {
    if (assignedRole === 1 || assignedRole === 2) {
      readyState[assignedRole] = true;
      customConfigs[assignedRole] = config;
      broadcastRoomStatus();

      if (readyState[1] && readyState[2]) {
        io.emit('startGame', customConfigs);
      }
    }
  });

  // 실시간 이동 데이터는 volatile로 전송해 패킷 밀림 방지
  socket.on('playerState', (data) => {
    socket.volatile.broadcast.emit('remotePlayerState', data);
  });

  socket.on('worldState', (data) => {
    socket.volatile.broadcast.emit('remoteWorldState', data);
  });

  // 슛, 점프 등 중요 단발성 액션은 일반 emit으로 확실하게 전달
  socket.on('playerAction', (actionData) => {
    socket.broadcast.emit('remotePlayerAction', actionData);
  });

  // 핑(지연시간) 측정용
  socket.on('pingCheck', (clientTime) => {
    socket.emit('pongCheck', clientTime);
  });

  socket.on('disconnect', () => {
    if (slots[1] === socket.id) {
      slots[1] = null;
      readyState[1] = false;
      customConfigs[1] = null;
      io.emit('playerLeft', { role: 1 });
    } else if (slots[2] === socket.id) {
      slots[2] = null;
      readyState[2] = false;
      customConfigs[2] = null;
      io.emit('playerLeft', { role: 2 });
    }
    broadcastRoomStatus();
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`서버 실행 중 (포트: ${PORT})`);
});
