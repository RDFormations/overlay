// Liaison avec l'appli pour l'overlay : mêmes événements que /events, par WebSocket (voir src/push.js).
export function openLink(query = '') {
  const link = new EventTarget();
  const ws = new WebSocket(`ws://${location.host}/live${query}`);
  ws.onmessage = (m) => {
    const x = /^event: (\w+)\ndata: ([\s\S]*?)\n\n$/.exec(m.data);
    if (x) link.dispatchEvent(new MessageEvent(x[1], { data: x[2] }));
  };
  ws.onclose = () => link.onerror?.();
  link.close = () => { ws.onclose = null; ws.close(); };
  return link;
}
