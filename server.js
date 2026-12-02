const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

// index.html 및 정적 파일 제공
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

  console.log(`접속: ${socket.id} -> 역할: ${assignedRole === 0 ? '관전자' : assignedRole + 'P'}`);
  socket.emit('assignRole', { role: assignedRole });
  broadcastRoomStatus();

  // 선수 커스텀 설정 및 준비 완료 수신
  socket.on('playerReady', (config) => {
    if (assignedRole === 1 || assignedRole === 2) {
      readyState[assignedRole] = true;
      customConfigs[assignedRole] = config;
      broadcastRoomStatus();

      // 1P와 2P 모두 준비 완료 시 게임 시작 신호 전송
      if (readyState[1] && readyState[2]) {
        io.emit('startGame', customConfigs);
      }
    }
  });

  // 플레이어 위치 및 액션 상태 동기화
  socket.on('playerState', (data) => {
    socket.broadcast.emit('remotePlayerState', data);
  });

  // 공, 점수, 피드백 상태 동기화 (1P 호스트 기준)
  socket.on('worldState', (data) => {
    socket.broadcast.emit('remoteWorldState', data);
  });

  // 2P가 손 바꾸기(비트윈)나 점프/슛/페이크 트리거 발생 시 전달
  socket.on('playerAction', (actionData) => {
    socket.broadcast.emit('remotePlayerAction', actionData);
  });

  socket.on('disconnect', () => {
    console.log(`접속 종료: ${socket.id} (${assignedRole}P)`);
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
