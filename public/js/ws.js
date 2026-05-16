/* ws.js — WebSocket client manager */

const WS = (() => {
  let _socket = null;
  let _reconnectTimer = null;
  let _handlers = {};
  let _connected = false;

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    _socket = new WebSocket(`${proto}://${location.host}`);

    _socket.onopen = () => {
      _connected = true;
      clearTimeout(_reconnectTimer);
      _emit('__connected');
    };

    _socket.onmessage = e => {
      try {
        const data = JSON.parse(e.data);
        _emit(data.type, data);
        _emit('*', data);
      } catch {}
    };

    _socket.onclose = () => {
      _connected = false;
      _emit('__disconnected');
      _reconnectTimer = setTimeout(connect, 3000);
    };

    _socket.onerror = () => {
      _socket.close();
    };
  }

  function disconnect() {
    clearTimeout(_reconnectTimer);
    if (_socket) _socket.close();
  }

  function on(event, fn) {
    if (!_handlers[event]) _handlers[event] = [];
    _handlers[event].push(fn);
    return () => off(event, fn);
  }

  function off(event, fn) {
    if (_handlers[event]) _handlers[event] = _handlers[event].filter(h => h !== fn);
  }

  function _emit(event, data) {
    (_handlers[event] || []).forEach(fn => fn(data));
  }

  function isConnected() { return _connected; }

  return { connect, disconnect, on, off, isConnected };
})();
