import { z } from 'zod';

// Mensagens de validação padrão em português.
z.config(z.locales.ptBR());

export * from './theme';
export * from './schemas';
export * from './courses';
export * from './video';
export * from './moments';
export * from './cohorts';
export * from './community';
export * from './gamification';
export * from './integrations';
export * from './platform-admin';
export * from './insights';
