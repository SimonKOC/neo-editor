import { defaultClientConditions, defaultServerConditions } from 'vite';

/** 저장소 안에서는 다른 패키지의 dist가 아니라 소스를 바로 쓴다. */
export const sourceConditions = ['@neo-editor/source', ...defaultClientConditions];
export const serverSourceConditions = ['@neo-editor/source', ...defaultServerConditions];
