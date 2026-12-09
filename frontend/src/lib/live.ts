'use client';

import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

// The API address without the /api/v1 prefix, because the live server listens at the root.
const ORIGIN = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/api\/v1\/?$/, '');

// One connection is shared by every staff screen open in this tab.
let socket: Socket | null = null;
const listeners = new Set<() => void>();

function connect() {
  if (socket) return;
  socket = io(ORIGIN, { withCredentials: true, transports: ['websocket', 'polling'] });
  socket.on('changed', () => listeners.forEach((fn) => fn()));
}

// Calls onChange whenever another screen in this restaurant changes an order, bill or request.
export function useStaffLive(onChange: () => void) {
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    connect();
    const fn = () => latest.current();
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
}
