// src/socket/socket.js
import { io } from "socket.io-client";

let socket = null;
let connectedOnce = false; // tránh gắn listener nhiều lần
let connectPromise = null;

const URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:4000";

function buildUser() {
  // TODO: thay bằng user thực tế sau khi login
  const uid =
    localStorage.getItem("uid") || "u" + Math.random().toString(36).slice(2, 8);
  const uname =
    localStorage.getItem("uname") ||
    "Guest " + Math.floor(Math.random() * 1000);
  localStorage.setItem("uid", uid);
  localStorage.setItem("uname", uname);
  return { id: uid, name: uname, email: "guest@example.com" };
}

export function connectSocket() {
  if (socket) return socket;

  const token = localStorage.getItem("jwt"); // nếu bạn có login JWT
  socket = io(URL, {
    withCredentials: true,
    transports: ["websocket", "polling"], // fallback an toàn
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
    timeout: 20000,
    auth: token ? { token } : undefined,
  });

  // Lần đầu attach listener
  if (!connectedOnce) {
    connectedOnce = true;

    socket.on("connect", () => {
      // gửi danh tính tối thiểu cho server (tuỳ server có dùng hay không)
      const me = buildUser();
      socket.emit("helloUser", me);
      // debug ping/pong nếu cần
      socket.emit("pingCheck");
    });

    // Khi reconnect xong → gửi lại info (và server sẽ emit lại role/roomState)
    socket.io.on("reconnect", () => {
      const me = buildUser();
      socket.emit("helloUser", me);
      // nếu có room đang chơi, GameRoom của bạn đã tự re-join bằng roomId lưu localStorage
    });

    socket.on("pongCheck", (t) => {
      // console.debug("[socket] pongCheck", t);
    });

    socket.on("connect_error", (err) => {
      // Hiển thị nhẹ, tránh spam UI
      console.warn("[socket] connect_error:", err?.message || err);
    });

    socket.on("error", (e) => {
      console.warn("[socket] error:", e);
    });

    // Nếu server bật engine connection_error (đã gợi ý), sẽ thấy log ở server
  }

  return socket;
}

// Promise chờ kết nối (tiện cho chỗ cần chắc chắn đã connect)
export function waitUntilConnected(timeoutMs = 8000) {
  if (socket?.connected) return Promise.resolve(socket);
  if (!socket) connectSocket();

  if (connectPromise) return connectPromise;

  connectPromise = new Promise((resolve, reject) => {
    const onConnect = () => {
      cleanup();
      resolve(socket);
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Socket connect timeout"));
    }, timeoutMs);

    function cleanup() {
      clearTimeout(timer);
      socket.off("connect", onConnect);
      socket.off("connect_error", onError);
    }

    socket.once("connect", onConnect);
    socket.once("connect_error", onError);
  }).finally(() => {
    connectPromise = null;
  });

  return connectPromise;
}

// Option: chủ động đóng (hiếm khi cần)
export function disconnectSocket() {
  if (!socket) return;
  try {
    socket.disconnect();
  } finally {
    socket = null;
    connectedOnce = false;
    connectPromise = null;
  }
}
