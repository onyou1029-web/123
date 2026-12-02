const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());

app.get("/", (req, res) => {
  res.send("2.5D Basketball Server is Running!");
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  // 무료 서버 지연 시 연결이 끊겼다 재연결되며 역할이 바뀌는 현상 방지
  pingTimeout: 20000,
  pingInterval: 10000
});

let slots = { 1: null, 2: null };
let readyState = { 1: false, 2: false };
let playerConfigs = { 1: null, 2: null };

function broadcastRoomStatus() {
  io.emit("roomStatus", {
    p1Connected: slots[1] !== null,
    p2Connected: slots[2] !== null,
    p1Ready: readyState[1],
    p2Ready: readyState[2]
  });
}

io.on("connection", (socket) => {
  let assignedRole = 0;

  if (slots[1] === null) {
    slots[1] = socket.id;
    assignedRole = 1;
  } else if (slots[2] === null) {
    slots[2] = socket.id;
    assignedRole = 2;
  }

  socket.emit("assignRole", { role: assignedRole });
  broadcastRoomStatus();

  socket.on("pingCheck", (clientTime) => {
    socket.emit("pongCheck", clientTime);
  });

  socket.on("playerReady", (config) => {
    if (assignedRole === 1 || assignedRole === 2) {
      readyState[assignedRole] = true;
      playerConfigs[assignedRole] = config;
      broadcastRoomStatus();

      if (readyState[1] && readyState[2]) {
        io.emit("startGame", playerConfigs);
      }
    }
  });

  socket.on("playerAction", (action) => {
    if (assignedRole === 1 || assignedRole === 2) {
      socket.broadcast.emit("remotePlayerAction", action);
    }
  });

  socket.on("playerState", (state) => {
    if (assignedRole === 1 || assignedRole === 2) {
      socket.broadcast.emit("remotePlayerState", state);
    }
  });

  socket.on("worldState", (worldData) => {
    if (assignedRole === 1) {
      socket.broadcast.emit("remoteWorldState", worldData);
    }
  });

  socket.on("disconnect", () => {
    if (slots[1] === socket.id) {
      slots[1] = null;
      readyState[1] = false;
      playerConfigs[1] = null;
      io.emit("playerLeft", { role: 1 });
    } else if (slots[2] === socket.id) {
      slots[2] = null;
      readyState[2] = false;
      playerConfigs[2] = null;
      io.emit("playerLeft", { role: 2 });
    }
    broadcastRoomStatus();
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
