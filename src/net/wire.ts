import type { Connect } from './room';
import type { Message } from './session';

const APP = 'skybreak-arena/1v1';

/**
 * Browser to browser. Public relays only pass on the first introduction, scrambled with
 * the room's code, and keep nothing: a room exists for as long as someone has its link.
 */
export const connect: Connect = async (code, events) => {
  // Loaded only by those who play online.
  const { joinRoom } = await import('trystero');
  const room = joinRoom({ appId: APP, password: code, identity: 'none', relayConfig: { warnOnRelayFailure: false } }, code);
  const game = room.makeAction<Message>('game');
  game.onMessage((message, { peerId }) => events.message(message, peerId));
  room.onPeerJoin(({ peerId }) => events.joined(peerId));
  room.onPeerLeave(({ peerId }) => events.left(peerId));
  room.onError(({ code: problem }) => {
    if (problem === 'peer-connect-failed') events.blocked();
  });
  return {
    // A message to someone who has just left is of no use to anyone.
    send: (message, target) => void game.send(message, { target }).catch(() => {}),
    leave: () => void room.leave().catch(() => {}),
  };
};
