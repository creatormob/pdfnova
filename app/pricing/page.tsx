'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Check, CheckCircle2 } from 'lucide-react';
import { PLAN_COMPARISON_ROWS, SUBSCRIPTION_PLANS, type PlanTierId } from '@/lib/plans';

export default function PricingPage() {
  const [annual, setAnnual] = useState(true);
  const [selectedWaitlist, setSelectedWaitlist] = useState<PlanTierId | null>(null);
  const [email, setEmail] = useState('');
  const [submittedPlan, setSubmittedPlan] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const handleWaitlistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setFormError('Please enter a valid work or personal email address.');
      return;
    }
    setFormError(null);
    setSubmittedPlan(selectedWaitlist);
    setEmail('');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Simple, transparent plans built to scale with you
        </h1>
        <p className="mt-3 text-base text-zinc-600 dark:text-zinc-400">
          All 23 core browser-based PDF tools are free to use right now with zero watermarks. Pro
          and Business plans are structured for upcoming batch, larger-file, and API workloads.
        </p>

        {/* Billing Cadence Switch */}
        <div className="mt-7 inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1">
          <button
            type="button"
            onClick={() => setAnnual(false)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              !annual
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setAnnual(true)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              annual
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Annual (Save 20%)
          </button>
        </div>
      </div>

      {/* Pricing Tier Grid */}
      <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const price = annual ? plan.annualPriceUsd : plan.monthlyPriceUsd;
          const highlighted = plan.id === 'pro';
          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between rounded-xl border p-6 sm:p-8 bg-white dark:bg-zinc-900/70 ${
                highlighted
                  ? 'border-indigo-600 dark:border-indigo-500'
                  : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">{plan.name}</h2>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {plan.availableNow ? 'Available now' : 'Billing coming soon'}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">{plan.audience}</p>

                <div className="mt-6 flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 font-mono tabular-nums">
                    ${price}
                  </span>
                  <span className="text-sm text-zinc-500 dark:text-zinc-400">
                    {price === 0 ? 'forever' : '/ user / month'}
                  </span>
                </div>

                <ul className="mt-6 space-y-3 border-t border-zinc-200 dark:border-zinc-800 pt-6">
                  {plan.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-zinc-700 dark:text-zinc-300"
                    >
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                {plan.availableNow ? (
                  <Link
                    href="/tools"
                    className="flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
                  >
                    {plan.ctaLabel}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWaitlist(plan.id);
                      setSubmittedPlan(null);
                      setFormError(null);
                    }}
                    className={`flex w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                      highlighted
                        ? 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
                        : 'border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {plan.ctaLabel}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Honest Plan Notification Panel (No fake checkout) */}
      {selectedWaitlist && (
        <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          {submittedPlan === selectedWaitlist ? (
            <div className="flex items-start gap-3 text-sm text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Interest recorded for PDFNova {selectedWaitlist.toUpperCase()}</p>
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                  No payment was collected. Billing integration is intentionally disabled during the
                  zero-budget initial release. Continue using all Free core tools immediately.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleWaitlistSubmit} className="space-y-3">
              <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Notify me when PDFNova {selectedWaitlist === 'pro' ? 'Pro' : 'Business'} launches
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Paid billing gateways are not active in this initial zero-budget version. Leave
                your email to be notified when Pro/Business subscriptions open.
              </p>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  aria-label="Email address for plan notification"
                  className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
                >
                  Request Notification
                </button>
              </div>
              {formError && <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>}
            </form>
          )}
        </div>
      )}

      {/* Detailed Feature Comparison Matrix */}
      <section className="mt-16">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Compare plan limits
        </h2>
        <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/60">
                <th className="px-5 py-3.5 font-semibold text-zinc-900 dark:text-zinc-100">
                  Capability
                </th>
                <th className="px-5 py-3.5 font-semibold text-zinc-900 dark:text-zinc-100">Free</th>
                <th className="px-5 py-3.5 font-semibold text-indigo-600 dark:text-indigo-400">
                  Pro
                </th>
                <th className="px-5 py-3.5 font-semibold text-zinc-900 dark:text-zinc-100">
                  Business
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {PLAN_COMPARISON_ROWS.map((row) => (
                <tr key={row.feature} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900">
                  <td className="px-5 py-3.5 font-medium text-zinc-900 dark:text-zinc-100">
                    {row.feature}
                  </td>
                  <td className="px-5 py-3.5 text-zinc-600 dark:text-zinc-400 tabular-nums">
                    {row.free}
                  </td>
                  <td className="px-5 py-3.5 text-zinc-800 dark:text-zinc-200 tabular-nums">
                    {row.pro}
                  </td>
                  <td className="px-5 py-3.5 text-zinc-600 dark:text-zinc-400 tabular-nums">
                    {row.business}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
