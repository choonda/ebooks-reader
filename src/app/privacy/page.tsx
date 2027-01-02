import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, BookOpenText } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Privacy Policy — booki',
  description:
    'Privacy Policy for booki, a personal cloud ebook library and AI co-reading studio, including Google user data handling and Limited Use compliance.',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] px-4 py-8 text-[var(--ink-primary)]">
      <div className="mx-auto max-w-2xl space-y-8">
        <header className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
          <Link href="/login" className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]">
              <BookOpenText className="size-5" />
            </div>
            <span className="font-serif text-lg font-semibold tracking-tight">booki</span>
          </Link>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back / 返回</span>
          </Link>
        </header>

        <main className="space-y-8 text-sm leading-relaxed text-[var(--ink-secondary)]">
          <section className="space-y-3">
            <h1 className="font-serif text-2xl font-semibold text-[var(--ink-primary)]">
              Privacy Policy · 隐私权政策
            </h1>
            <p className="text-xs">
              Application: <strong className="text-[var(--ink-primary)]">booki</strong> (
              https://booki-lovat.vercel.app) · Last updated: 2027-01-02
            </p>
            <p>
              booki is a personal cloud ebook library and AI co-reading web application. This
              Privacy Policy explains what information booki collects, how it is used, stored,
              and protected, and how you can delete your data.
            </p>
            <p>
              booki 是一款个人云端电子书书架与 AI 伴读网页应用。本隐私权政策说明 booki 如何收集、使用、存储和保护您的信息，以及您如何删除数据。
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--ink-primary)]">
              1. Information We Collect · 我们收集的信息
            </h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-[var(--ink-primary)]">Google Sign-In / Account Data:</strong>{' '}
                When you sign in with Google or email via Supabase Auth, booki receives your email
                address, basic profile identifier, and (if provided by Google) display name and
                avatar URL solely to authenticate you and isolate your personal bookshelf.
              </li>
              <li>
                <strong className="text-[var(--ink-primary)]">Google Drive (Optional):</strong>{' '}
                Only if you click &ldquo;Pick from Google Drive,&rdquo; booki requests the minimal{' '}
                <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-xs">
                  drive.file
                </code>{' '}
                scope to access the specific ebook file you explicitly select in the Google Drive
                Picker. booki never scans, lists, or accesses other files in your Drive.
              </li>
              <li>
                <strong className="text-[var(--ink-primary)]">User-Provided Reading Data:</strong>{' '}
                Ebooks (.epub / .pdf) you upload, reading progress, highlights, notes, tags,
                bookmarks, and AI chat messages that you create within booki.
              </li>
            </ul>
            <p>
              当您使用 Google 或邮箱登录时，booki 仅通过 Supabase Auth 获取您的邮箱、账户标识及基础资料，用于身份验证与个人书房隔离。若您主动使用 Google Drive 导入功能，仅申请最小权限（<code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-xs">drive.file</code>），只读取您手动选中的单个电子书文件。
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--ink-primary)]">
              2. How We Use Your Data · 数据使用方式
            </h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>To sign you in and maintain your private, cloud-synced bookshelf.</li>
              <li>To save reading progress, highlights, notes, and cross-book search indexes.</li>
              <li>
                To answer your explicit AI co-reading requests (chat, summaries, explanations, and
                spoiler-free recaps) using the relevant book excerpts you choose to index.
              </li>
              <li>
                booki does <strong className="text-[var(--ink-primary)]">not</strong> sell, rent,
                trade, or share your personal data or Google user data with third parties for
                advertising, marketing, or profiling.
              </li>
            </ul>
            <p>
              您的数据仅用于登录验证、云端书架同步、阅读进度与笔记保存，以及您主动发起的 AI 伴读功能。booki 绝不会出售、出租或将您的个人数据或 Google 用户数据用于广告投放或用户画像。
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--ink-primary)]">
              3. Google API Limited Use Compliance · Google API 有限使用声明
            </h2>
            <p>
              booki&apos;s use and transfer to any other app of information received from Google
              APIs will adhere to the{' '}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-[var(--accent-primary)] underline underline-offset-2"
              >
                Google API Services User Data Policy
              </a>
              , including the <strong className="text-[var(--ink-primary)]">Limited Use</strong>{' '}
              requirements. Google user data is never used to train generalized AI/ML models, and
              is not shared with third-party data brokers or advertisers.
            </p>
            <p>
              booki 对从 Google API 获取的信息的使用与传输严格遵守{' '}
              <strong className="text-[var(--ink-primary)]">Google API Services User Data Policy</strong>{' '}
              及其<strong className="text-[var(--ink-primary)]">有限使用（Limited Use）</strong>要求。Google 用户数据不会被用于训练通用 AI/ML 模型，也不会提供给广告商或数据经纪商。
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--ink-primary)]">
              4. Storage, Security & Retention · 存储、安全与保留
            </h2>
            <p>
              Data is stored securely using Supabase (PostgreSQL database and private object
              storage) hosted over HTTPS/TLS encryption. All database tables and storage buckets
              enforce PostgreSQL Row-Level Security (RLS) so each user can only access their own
              records. Data is retained for as long as your account remains active or until you
              delete it.
            </p>
            <p>
              数据通过 HTTPS/TLS 加密存储在 Supabase（PostgreSQL 数据库与私有对象存储）中，所有表与存储桶均启用行级安全策略（RLS），确保每位用户只能访问自己的数据。
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--ink-primary)]">
              5. Data Deletion & User Rights · 数据删除与用户权利
            </h2>
            <p>
              You can delete individual ebooks (along with their stored files, highlights, and AI
              index chunks), notes, bookmarks, and chat conversations directly inside booki at any
              time. You can also revoke booki&apos;s access to your Google account at any time from
              your Google Account Permissions page. To request full account deletion, contact the
              site administrator using the support email shown on the Google OAuth consent screen.
            </p>
            <p>
              您可以随时在 booki 内删除单本书籍（含原文件、划线及 AI 索引）、笔记与对话记录，也可在 Google 账户安全设置中随时撤销授权。如需注销整个账户并清除全部数据，请联系 Google OAuth 同意屏幕上展示的支持邮箱。
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[var(--ink-primary)]">
              6. Changes to This Policy · 政策更新
            </h2>
            <p>
              We may update this Privacy Policy as booki evolves. Material changes will be
              reflected on this page with an updated effective date.
            </p>
            <p>
              随着 booki 功能迭代，本政策可能会适时更新，并在此页面标注最新更新日期。
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
