'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ChevronRight, HelpCircle, Mail, ScrollText, X } from 'lucide-react';
import { authInput, authLabel, authPrimary } from './AuthLayout';

// Support requests open in the person's email app, addressed to this inbox.
// Set NEXT_PUBLIC_SUPPORT_EMAIL on the frontend service in Render, then redeploy.
const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? '';

export const FAQS: { q: string; a: string }[] = [
  {
    q: 'What is ServX?',
    a: 'ServX is a platform for restaurants and cafes. Guests scan a table QR code to order, call a waiter, pay their bill and leave feedback. Your team manages orders, kitchen screens, tables, menu, customers and reviews from one dashboard.',
  },
  {
    q: 'How do I create my restaurant account?',
    a: 'Choose Create account and enter your restaurant name, your name, a business email and a password. You become the owner and can then add outlets, tables and staff.',
  },
  {
    q: 'How do I reset my password?',
    a: 'Email-based password reset isn’t set up yet. Use Need Help to send us a message and we’ll help you get back in.',
  },
  {
    q: 'How do I verify my email?',
    a: 'Email verification isn’t turned on yet, so new accounts can sign in straight away.',
  },
  {
    q: 'Can I manage multiple restaurant branches?',
    a: 'Yes. Add outlets from the Outlets page. Each outlet can have its own tables and staff, and staff can be limited to a single outlet.',
  },
  {
    q: 'How can I contact support?',
    a: 'Tap Need Help, fill in the form and send it. It opens in your email app, addressed to our support team.',
  },
  {
    q: 'Is my restaurant data secure?',
    a: 'Passwords are stored as one-way hashes, sign-in uses secure HTTP-only cookies, and repeated failed sign-ins are temporarily locked. ServX doesn’t hold any security certifications yet.',
  },
];

// Two tappable cards below the auth card.
export function HelpLinks({ onSupport, onFaq }: { onSupport: () => void; onFaq: () => void }) {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-[#e07a94]/20 bg-[#3a0e1e]/60 backdrop-blur-xl">
      <button
        type="button"
        onClick={onSupport}
        className="flex min-h-12 items-center gap-3 px-3 py-2.5 text-left transition hover:bg-[#e07a94]/10"
      >
        <HelpCircle className="h-5 w-5 shrink-0 text-[#e07a94]" />
        <span className="flex-1">
          <span className="block text-sm font-semibold text-white">Need Help?</span>
          <span className="block text-xs text-[#e7b9c5]">Ask our support team</span>
        </span>
        <ChevronRight className="h-4 w-4 text-[#e7b9c5]" />
      </button>
      <button
        type="button"
        onClick={onFaq}
        className="flex min-h-12 items-center gap-3 border-l border-[#e07a94]/20 px-3 py-2.5 text-left transition hover:bg-[#e07a94]/10"
      >
        <ScrollText className="h-5 w-5 shrink-0 text-[#e07a94]" />
        <span className="flex-1">
          <span className="block text-sm font-semibold text-white">FAQs</span>
          <span className="block text-xs text-[#e7b9c5]">Find answers</span>
        </span>
        <ChevronRight className="h-4 w-4 text-[#e7b9c5]" />
      </button>
    </div>
  );
}

// Bottom sheet holding the support form or the FAQ list.
export function HelpSheet({ kind, onClose }: { kind: 'support' | 'faq'; onClose: () => void }) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={kind === 'support' ? 'Need help' : 'FAQs'}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div
        className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-3xl border-t border-[#e07a94]/25 bg-[#2a0b15] p-5 sm:inset-y-10 sm:bottom-auto sm:mx-auto sm:max-w-md sm:rounded-3xl sm:border"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}
      >
        <div className="mb-4 flex items-center justify-between">
          <p className="text-lg font-bold text-white">{kind === 'support' ? 'Ask our support team' : 'Find answers'}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-11 w-11 place-items-center rounded-full bg-[#3a0e1e] text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {kind === 'support' ? <SupportForm /> : <FaqList />}
      </div>
    </div>
  );
}

function SupportForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!SUPPORT_EMAIL) return;
    const body = `Name: ${name}\nEmail: ${email}\n\n${message}`;
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`[ServX] ${subject}`)}&body=${encodeURIComponent(body)}`;
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className={authLabel}>Your name</span>
        <input required value={name} onChange={(e) => setName(e.target.value)} className={authInput} />
      </label>
      <label className="block">
        <span className={authLabel}>Your email</span>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={authInput} />
      </label>
      <label className="block">
        <span className={authLabel}>Subject</span>
        <input required maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} className={authInput} />
      </label>
      <label className="block">
        <span className={authLabel}>Message</span>
        <textarea
          required
          rows={4}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className={`${authInput} min-h-24 py-3`}
        />
      </label>
      {SUPPORT_EMAIL ? (
        <button type="submit" className={authPrimary}>
          <Mail className="h-4 w-4" /> Send message
        </button>
      ) : (
        <p className="rounded-xl border border-[#e07a94]/30 bg-[#3a0e1e] px-3 py-2 text-sm text-[#f7d6dc]">
          The support inbox isn&apos;t set up yet, so this form can&apos;t send messages.
        </p>
      )}
    </form>
  );
}

function FaqList() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <ul className="divide-y divide-[#e07a94]/15 overflow-hidden rounded-2xl border border-[#e07a94]/20 bg-[#3a0e1e]/60">
      {FAQS.map((item, i) => {
        const isOpen = open === i;
        return (
          <li key={item.q}>
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : i)}
              aria-expanded={isOpen}
              className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-white"
            >
              {item.q}
              <ChevronRight className={`h-4 w-4 shrink-0 text-[#e07a94] transition ${isOpen ? 'rotate-90' : ''}`} />
            </button>
            {isOpen && <p className="px-4 pb-4 text-sm leading-relaxed text-[#f0c9d3]">{item.a}</p>}
          </li>
        );
      })}
    </ul>
  );
}
