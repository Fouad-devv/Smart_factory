import { Client, IMessage, StompSubscription } from '@stomp/stompjs';
import Constants from 'expo-constants';
import type { Alert, ColdUnit, Reading } from '../types';

type EventCallback<T> = (data: T) => void;

const WS_URL = (Constants.expoConfig!.extra as any).wsUrl as string;

class ColdChainWebSocket {
  private client: Client | null = null;
  private subscriptions = new Map<string, StompSubscription>();
  private pending: Array<() => void> = [];

  connect(accessToken: string) {
    if (this.client?.active) return;

    this.client = new Client({
      brokerURL:         WS_URL,
      connectHeaders:    { Authorization: `Bearer ${accessToken}` },
      reconnectDelay:    5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        this.pending.forEach(fn => fn());
        this.pending = [];
      },
    });

    this.client.activate();
  }

  disconnect() {
    this.subscriptions.forEach(s => s.unsubscribe());
    this.subscriptions.clear();
    this.pending = [];
    this.client?.deactivate();
    this.client = null;
  }

  private addSubscription(destination: string, cb: (msg: IMessage) => void): void {
    if (this.subscriptions.has(destination)) return;

    const doSubscribe = () => {
      if (!this.client) return;
      const sub = this.client.subscribe(destination, cb);
      this.subscriptions.set(destination, sub);
    };

    if (this.client?.connected) {
      doSubscribe();
    } else {
      this.pending.push(doSubscribe);
    }
  }

  onUnitUpdate(unitId: number, cb: EventCallback<Pick<ColdUnit, 'status'>>) {
    this.addSubscription(`/topic/units/${unitId}/status`, msg => {
      cb(JSON.parse(msg.body) as ColdUnit);
    });
  }

  onNewAlert(cb: EventCallback<Alert>) {
    this.addSubscription('/user/queue/alerts', msg => {
      cb(JSON.parse(msg.body) as Alert);
    });
  }

  onNewReading(unitId: string, cb: EventCallback<Reading>) {
    this.addSubscription(`/topic/units/${unitId}/readings`, msg => {
      cb(JSON.parse(msg.body) as Reading);
    });
  }
}

export const wsClient = new ColdChainWebSocket();
