import { createCollaboration } from '@neo-editor/collab';
import { NeoEditor } from '@neo-editor/ui';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';

const params = new URLSearchParams(location.search);
const name = params.get('name') ?? `사용자 ${Math.floor(Math.random() * 900 + 100)}`;
const doc = new Y.Doc();
const provider = new WebsocketProvider('ws://127.0.0.1:5190/collab', params.get('doc') ?? 'demo', doc);
const editor = NeoEditor.create('#editor', {
  readOnly: true, // 내용을 받기 전에는 편집하지 못하게 한다
  trackChanges: { author: name },
  uploadImage: '/api/images',
  collaboration: createCollaboration({ document: doc, awareness: provider.awareness, user: { name } }),
});
Object.assign(window, { editor });

const status = document.querySelector('#status')!;
provider.on('status', ({ status: value }: { status: string }) => {
  status.textContent = value === 'connected' ? `${name}(으)로 연결됨` : '연결이 끊겼습니다. 다시 연결하면 편집한 내용이 합쳐집니다.';
});
provider.on('sync', (synced: boolean) => synced && editor.setReadOnly(false));
