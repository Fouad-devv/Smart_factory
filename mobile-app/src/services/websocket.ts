import { Client, IMessage } from '@stomp/stompjs';
import Constants from 'expo-constants';
import type { Alert, ColdUnit, Reading } from '../types';

type EventCallback<T> = (data: T) => void;

const WS_URL = (Constants.expoConfig!.extra as any).wsUrl as string;

class ColdChainWebSocket {
  private client: Client | null = null;
  private token: string | null = null;

  connect(accessToken: string) {
    if (this.client?.active) return;
    this.token = accessToken;

    this.client = new Client({
      brokerURL:          WS_URL + '/ws',
      connectHeaders:     { Authorization: `Bearer ${accessToken}` },
      reconnectDelay:     5000,
      heartbeatIncoming:  10000,
      heartbeatOutgoing:  10000,
    });

    this.client.activate();
  }

  disconnect() {
    this.client?.deactivate();
    this.client = null;
  }

  onUnitUpdate(unitId: string, cb: EventCallback<ColdUnit>) {
    this.client?.subscribe(`/topic/units/${unitId}`, (msg: IMessage) => {
      cb(JSON.parse(msg.body) as ColdUnit);
    });
  }

  onNewAlert(cb: EventCallback<Alert>) {
    this.client?.subscribe('/user/queue/alerts', (msg: IMessage) => {
      cb(JSON.parse(msg.body) as Alert);
    });
  }

  onNewReading(unitId: string, cb: EventCallback<Reading>) {
    this.client?.subscribe(`/topic/readings/${unitId}`, (msg: IMessage) => {
      cb(JSON.parse(msg.body) as Reading);
    });
  }
}

export const wsClient = new ColdChainWebSocket();
