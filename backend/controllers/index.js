const { registerGameHandlers } = require("./gameController");
const { registerSocialHandlers } = require("./socialController"); // NEW

io.on("connection", (socket) => {
  registerGameHandlers(io, socket);
  registerSocialHandlers(io, socket); // NEW
});
