const express = require('express');
const http = require('http');
const socketIo = require('socket.io');

const app = express();
const server = http.createServer(app);

// 配置 CORS
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  transports: ['websocket', 'polling']
});

// 房间管理
const rooms = new Map();

// 健康检查端点
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    activeRooms: Array.from(rooms.keys()).length,
    server: 'AlmaLinux 8'
  });
});

app.get('/', (req, res) => {
  res.send('WebRTC信令服务器运行在AlmaLinux 8');
});

io.on('connection', (socket) => {
  console.log('用户连接:', socket.id, new Date().toISOString());

  // 加入房间
  socket.on('join-room', (data) => {
    const { roomId, userId } = data;
    
    if (!roomId || !userId) {
      socket.emit('error', { message: '房间ID和用户ID不能为空' });
      return;
    }

    // 离开之前加入的房间
    if (socket.roomId) {
      socket.leave(socket.roomId);
    }

    socket.join(roomId);
    socket.roomId = roomId;
    socket.userId = userId;

    // 房间管理
    if (!rooms.has(roomId)) {
      rooms.set(roomId, new Set());
    }
    rooms.get(roomId).add(userId);

    // 通知房间内其他用户
    socket.to(roomId).emit('user-joined', { 
      userId, 
      socketId: socket.id 
    });

    console.log(`用户 ${userId} 加入房间 ${roomId}`);
  });

  // WebRTC 信令转发
  socket.on('webrtc-offer', (data) => {
    if (socket.roomId) {
      socket.to(socket.roomId).emit('webrtc-offer', data);
    }
  });

  socket.on('webrtc-answer', (data) => {
    if (socket.roomId) {
      socket.to(socket.roomId).emit('webrtc-answer', data);
    }
  });

  socket.on('ice-candidate', (data) => {
    if (socket.roomId) {
      socket.to(socket.roomId).emit('ice-candidate', data);
    }
  });

  // 离开房间
  socket.on('leave-room', () => {
    if (socket.roomId && socket.userId) {
      const roomId = socket.roomId;
      const userId = socket.userId;
      
      socket.leave(roomId);
      
      if (rooms.has(roomId)) {
        rooms.get(roomId).delete(userId);
        if (rooms.get(roomId).size === 0) {
          rooms.delete(roomId);
        }
      }
      
      socket.to(roomId).emit('user-left', { userId });
      console.log(`用户 ${userId} 离开房间 ${roomId}`);
    }
  });

  socket.on('disconnect', () => {
    console.log('用户断开连接:', socket.id);
    
    if (socket.roomId && socket.userId) {
      const roomId = socket.roomId;
      const userId = socket.userId;
      
      if (rooms.has(roomId)) {
        rooms.get(roomId).delete(userId);
        if (rooms.get(roomId).size === 0) {
          rooms.delete(roomId);
        }
      }
      
      socket.to(roomId).emit('user-left', { userId });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`信令服务器运行在端口 ${PORT} (AlmaLinux 8)`);
});
