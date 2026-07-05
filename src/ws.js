const { WebSocketServer } = require("ws");

function createBroadcaster(server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  function broadcast(event) {
    const payload = JSON.stringify(event);
    wss.clients.forEach((client) => {
      if (client.readyState === 1) client.send(payload);
    });
  }

  return { broadcast };
}

module.exports = { createBroadcaster };
