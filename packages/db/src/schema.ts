import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Multi-tenant em banco único: toda tabela de dados de cliente carrega tenant_id.
 * Usuários são por tenant (o mesmo e-mail pode existir em plataformas diferentes).
 */

export const userRole = pgEnum('user_role', ['owner', 'admin', 'member']);
export const domainKind = pgEnum('domain_kind', ['subdomain', 'custom']);

export const tenants = pgTable('tenants', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  theme: jsonb('theme').$type<Record<string, unknown>>().notNull().default({}),
  /** Preenchido quando o dono da plataforma suspende o cliente: o site sai do ar e ninguém entra. */
  suspendedAt: timestamp('suspended_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** hostname -> tenant. Subdomínio padrão e (futuro) domínio próprio usam o mesmo caminho. */
export const domains = pgTable('domains', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  hostname: text('hostname').notNull().unique(),
  kind: domainKind('kind').notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    name: text('name').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: userRole('role').notNull().default('member'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_tenant_email_uq').on(t.tenantId, t.email)],
);

/** Sessões opacas (só o hash do token fica no banco). Servem para cookie (web) e Bearer (app). */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

/* ───────────────────────────── Cursos ───────────────────────────── */

export const courseStatus = pgEnum('course_status', ['draft', 'published']);
/** open = qualquer membro logado; restricted = só quem tem matrícula (manual ou via checkout). */
export const courseAccess = pgEnum('course_access', ['open', 'restricted']);
export const enrollmentSource = pgEnum('enrollment_source', ['manual', 'hotmart', 'kiwify', 'checkout']);

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

export const courses = pgTable(
  'courses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    coverUrl: text('cover_url'),
    status: courseStatus('status').notNull().default('draft'),
    access: courseAccess('access').notNull().default('restricted'),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('courses_tenant_idx').on(t.tenantId, t.position)],
);

export const courseModules = pgTable(
  'course_modules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('course_modules_course_idx').on(t.courseId, t.position)],
);

export const lessons = pgTable(
  'lessons',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    moduleId: uuid('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    /** YouTube, Vimeo, Panda, Bunny (embed) ou arquivo .mp4/.m3u8. */
    videoUrl: text('video_url'),
    durationSeconds: integer('duration_seconds'),
    /** Aula liberada para quem ainda não tem acesso (degustação). */
    isFreePreview: boolean('is_free_preview').notNull().default(false),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('lessons_module_idx').on(t.moduleId, t.position), index('lessons_course_idx').on(t.courseId)],
);

export const enrollments = pgTable(
  'enrollments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    source: enrollmentSource('source').notNull().default('manual'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('enrollments_user_course_uq').on(t.userId, t.courseId), index('enrollments_course_idx').on(t.courseId)],
);

export const lessonProgress = pgTable(
  'lesson_progress',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    lastViewedAt: timestamp('last_viewed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.lessonId] }),
    index('lesson_progress_user_viewed_idx').on(t.userId, t.lastViewedAt),
    index('lesson_progress_user_course_idx').on(t.userId, t.courseId),
  ],
);

/* ───────────────────────────── Turmas ───────────────────────────── */

/** Turma = grupo de membros que libera um conjunto de cursos (e, depois, grupos da comunidade). */
export const cohorts = pgTable(
  'cohorts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    ...timestamps,
  },
  (t) => [index('cohorts_tenant_idx').on(t.tenantId)],
);

export const cohortCourses = pgTable(
  'cohort_courses',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    cohortId: uuid('cohort_id')
      .notNull()
      .references(() => cohorts.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.cohortId, t.courseId] }), index('cohort_courses_course_idx').on(t.courseId)],
);

export const cohortMembers = pgTable(
  'cohort_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    cohortId: uuid('cohort_id')
      .notNull()
      .references(() => cohorts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    source: enrollmentSource('source').notNull().default('manual'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('cohort_members_cohort_user_uq').on(t.cohortId, t.userId), index('cohort_members_user_idx').on(t.userId)],
);

/* ───────────────────────────── Comunidade ───────────────────────────── */

/** all = qualquer membro logado; cohorts = só alunos das turmas vinculadas. */
export const communityVisibility = pgEnum('community_visibility', ['all', 'cohorts']);

export const communityGroups = pgTable(
  'community_groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    visibility: communityVisibility('visibility').notNull().default('all'),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('community_groups_tenant_idx').on(t.tenantId, t.position)],
);

export const communityGroupCohorts = pgTable(
  'community_group_cohorts',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id')
      .notNull()
      .references(() => communityGroups.id, { onDelete: 'cascade' }),
    cohortId: uuid('cohort_id')
      .notNull()
      .references(() => cohorts.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.cohortId] }), index('community_group_cohorts_cohort_idx').on(t.cohortId)],
);

/** Momentos que os alunos marcam no vídeo de uma aula. */
export const lessonMoments = pgTable(
  'lesson_moments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    seconds: integer('seconds').notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('lesson_moments_lesson_idx').on(t.lessonId, t.seconds)],
);

/** post = conversa livre; win = vitória; question = dúvida; tip = dica. */
export const postKind = pgEnum('post_kind', ['post', 'win', 'question', 'tip']);

export const posts = pgTable(
  'posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id')
      .notNull()
      .references(() => communityGroups.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    kind: postKind('kind').notNull().default('post'),
    pinnedAt: timestamp('pinned_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('posts_group_created_idx').on(t.groupId, t.createdAt)],
);

export const postComments = pgTable(
  'post_comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    /** Marcada como melhor resposta de uma dúvida (no máximo uma por post). */
    bestAt: timestamp('best_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('post_comments_post_idx').on(t.postId, t.createdAt)],
);

export const postLikes = pgTable(
  'post_likes',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Uma reação por pessoa em cada post: like, clap, inspired ou helped. */
    reaction: text('reaction').notNull().default('like'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })],
);

/* ───────────────────────────── Integrações (Hotmart, Kiwify) ───────────────────────────── */

export const integrationProvider = pgEnum('integration_provider', ['hotmart', 'kiwify']);

/** Uma linha por plataforma de vendas. A chave vai na URL do webhook; o segredo confere a origem. */
export const integrations = pgTable(
  'integrations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    provider: integrationProvider('provider').notNull(),
    urlKey: text('url_key').notNull().unique(),
    /** Hotmart: hottok. Kiwify: token do webhook (assina o corpo). */
    secret: text('secret'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('integrations_tenant_provider_uq').on(t.tenantId, t.provider)],
);

/** Produto da plataforma de vendas -> curso ou turma que ele libera (um dos dois). */
export const integrationProducts = pgTable(
  'integration_products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    provider: integrationProvider('provider').notNull(),
    externalProductId: text('external_product_id').notNull(),
    courseId: uuid('course_id').references(() => courses.id, { onDelete: 'cascade' }),
    cohortId: uuid('cohort_id').references(() => cohorts.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('integration_products_lookup_idx').on(t.tenantId, t.provider, t.externalProductId)],
);

/** Compra aprovada de quem ainda não tem conta: o acesso é liberado quando a pessoa se cadastra. */
export const pendingGrants = pgTable(
  'pending_grants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    provider: integrationProvider('provider').notNull(),
    externalProductId: text('external_product_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('pending_grants_uq').on(t.tenantId, t.email, t.provider, t.externalProductId)],
);

/** Histórico do que chegou, para o dono conferir. Não guarda o corpo do webhook. */
export const webhookEvents = pgTable(
  'webhook_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    provider: integrationProvider('provider').notNull(),
    eventType: text('event_type').notNull(),
    externalProductId: text('external_product_id'),
    email: text('email'),
    result: text('result').notNull(),
    message: text('message').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('webhook_events_tenant_idx').on(t.tenantId, t.createdAt)],
);

export type IntegrationRow = typeof integrations.$inferSelect;
/* ───────────────────────────── Dono da plataforma ───────────────────────────── */

/** Sessões do painel do dono da plataforma (credenciais vêm das variáveis de ambiente). */
export const platformSessions = pgTable('platform_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Linha única (id = 1) com as configurações gerais. */
export const platformSettings = pgTable('platform_settings', {
  id: integer('id').primaryKey().default(1),
  /** true = qualquer pessoa cria uma plataforma no domínio principal. */
  signupOpen: boolean('signup_open').notNull().default(true),
});

/** Código de uso único para o suporte entrar no painel de um cliente sem saber a senha. */
export const loginCodes = pgTable('login_codes', {
  codeHash: text('code_hash').primaryKey(),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export type CommunityGroupRow = typeof communityGroups.$inferSelect;
export type PostRow = typeof posts.$inferSelect;
export type TenantRow = typeof tenants.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type CourseRow = typeof courses.$inferSelect;
export type CourseModuleRow = typeof courseModules.$inferSelect;
export type LessonRow = typeof lessons.$inferSelect;
