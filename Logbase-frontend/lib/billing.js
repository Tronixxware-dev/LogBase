// Plain helpers for the Billing page and the plan banner (no React in here, so they are easy to test).

import { formatDate, formatMoney } from '@/lib/format';

// "Unlimited" or the number
export function limitText(limit) {
  return limit == null ? 'Unlimited' : Number(limit).toLocaleString();
}

// How full a meter is, 0 to 100. No limit = nothing to fill.
export function usagePercent(used, limit) {
  if (limit == null) return 0;
  if (limit === 0) return used > 0 ? 100 : 0;
  return Math.min(100, Math.round((Number(used) / limit) * 100));
}

// "3 days" / "1 day" / "today"
export function daysText(days) {
  if (days <= 0) return 'less than a day';
  return `${days} day${days === 1 ? '' : 's'}`;
}

// What the orders are called for this business ("laundry orders", "tailoring orders")
export function orderNounOf(sub) {
  return (sub && sub.orderNoun) || 'orders';
}

// Why a laundry or tailoring business cannot take new orders: the Free plan allows a number of orders each month (sub.freeOrders)
function ordersEndedText(sub) {
  const planName = sub.lastPaidPlan ? `${sub.lastPaidPlan.charAt(0).toUpperCase()}${sub.lastPaidPlan.slice(1)} ` : '';
  const ended = sub.state === 'expired' ? `Your ${planName}plan has ended, so you are on the Free plan. ` : '';
  const free = sub.freeOrders;
  if (free) return `${ended}The Free plan allows ${free.limit} ${orderNounOf(sub)} a month and you have taken ${free.used}.`;
  return `${ended}You have used all the orders the Free plan allows this month.`;
}

// The line at the top of the Billing page.
//   tone: 'good' | 'warn' | 'bad'
export function statusOf(sub) {
  if (!sub) return null;
  if (sub.state === 'trialing') {
    const orders = sub.trialOrders;
    if (orders) {
      const left = Math.max(0, orders.limit - orders.used);
      return {
        tone: sub.daysLeft <= 5 || left <= 10 ? 'warn' : 'good',
        label: 'Free trial',
        detail: `You are trying the ${sub.planName} plan free. The trial ends after ${orders.limit} ${orderNounOf(sub)} or ${daysText(sub.daysLeft)} (${formatDate(sub.endsAt)}), whichever comes first. You have taken ${orders.used} of ${orders.limit} ${orderNounOf(sub)}.`,
      };
    }
    return {
      tone: sub.daysLeft <= 5 ? 'warn' : 'good',
      label: 'Free trial',
      detail: `You are trying the ${sub.planName} plan free. ${daysText(sub.daysLeft)} left (ends ${formatDate(sub.endsAt)}).`,
    };
  }
  if (sub.state === 'active') {
    return {
      tone: sub.daysLeft <= 5 ? 'warn' : 'good',
      label: 'Active',
      detail: `Paid until ${formatDate(sub.endsAt)} (${daysText(sub.daysLeft)} left).`,
    };
  }
  if (sub.ordersBlocked) {
    return {
      tone: 'bad',
      label: 'Limit reached',
      detail: `${ordersEndedText(sub)} You cannot take new ${orderNounOf(sub)} until you choose a plan or next month starts. What you already have is all still here.`,
    };
  }
  if (sub.state === 'expired') {
    return {
      tone: 'bad',
      label: 'Ended',
      detail: `Your ${sub.lastPaidPlan ? `${sub.lastPaidPlan.charAt(0).toUpperCase()}${sub.lastPaidPlan.slice(1)} ` : ''}plan ended, so you are back on the Free plan. Nothing was deleted.`,
    };
  }
  // the 30-day free trial of a paid plan has run out and nothing was paid
  if (sub.trialUsed && sub.state === 'trial_ended') {
    const was = sub.chosenPlan ? `${sub.chosenPlan.charAt(0).toUpperCase()}${sub.chosenPlan.slice(1)} ` : '';
    return {
      tone: 'warn',
      label: 'Trial ended',
      detail: `Your 30-day free trial of the ${was}plan has ended, so you are on the Free plan. Nothing was deleted. Pay for a plan below to get everything back.`,
    };
  }
  const free = sub.freeOrders;
  return {
    tone: 'good',
    label: 'Free',
    detail: free
      ? `You are on the Free plan. You have taken ${free.used} of ${free.limit} ${orderNounOf(sub)} this month. Choose a plan any time to take more.`
      : 'You are on the Free plan. Choose a plan any time for more stock and staff.',
  };
}

// The same strip inside the store app: only how the business stands against its plan (no prices, no buttons, no Billing page there).
export function inAppNotice(sub, usage) {
  if (!sub) return null;
  if (sub.ordersBlocked) {
    return { tone: 'bad', text: `${ordersEndedText(sub)} You cannot take new ${orderNounOf(sub)} on your current plan until next month. What you already have stays here.` };
  }
  if (sub.freeOrders) {
    const left = Math.max(0, sub.freeOrders.limit - sub.freeOrders.used);
    if (left <= 5) return { tone: 'warn', text: `You have taken ${sub.freeOrders.used} of the ${sub.freeOrders.limit} ${orderNounOf(sub)} your plan allows this month, so ${left} ${left === 1 ? 'is' : 'are'} left.` };
  }
  const limit = sub.limits ? sub.limits.stocks : null;
  const units = usage ? Number(usage.stocks) : NaN;
  if (limit != null && Number.isFinite(units)) {
    if (units >= limit) return { tone: 'bad', text: `You have reached the ${limitText(limit)} units in stock that your ${sub.planName} plan holds. You can keep selling, but you cannot add more stock.` };
    if (limit > 0 && units >= limit * 0.9) return { tone: 'warn', text: `You are using ${limitText(units)} of the ${limitText(limit)} units in stock that your ${sub.planName} plan holds.` };
  }
  // where the plan itself stands (no prices and no buttons in the app)
  if (sub.state === 'active' && sub.daysLeft <= 5) return { tone: 'warn', text: `Your ${sub.planName} plan ends in ${daysText(sub.daysLeft)}.` };
  if (sub.state === 'trialing' && sub.daysLeft <= 5) return { tone: 'warn', text: `Your free trial of the ${sub.planName} plan ends in ${daysText(sub.daysLeft)}.` };
  if (sub.state === 'expired') return { tone: 'bad', text: `Your ${sub.lastPaidPlan ? `${sub.lastPaidPlan.charAt(0).toUpperCase()}${sub.lastPaidPlan.slice(1)} ` : ''}plan has ended, so your account is on the Free plan. Nothing was deleted.` };
  if (sub.trialUsed && sub.state === 'trial_ended') return { tone: 'warn', text: 'Your free trial has ended, so your account is on the Free plan. Nothing was deleted.' };
  return null;
}

// The online shop's free month (Free and Starter plans): said when 5 days or fewer are left, and once it has ended.
// onlineShop: { state: 'full' | 'ready' | 'trial' | 'ended', days, made } from the billing data. inApp: no plans or buttons there.
export function shopNotice(onlineShop, inApp) {
  if (!onlineShop) return null;
  if (onlineShop.state === 'trial' && onlineShop.days <= 5) {
    return {
      tone: 'warn',
      text: inApp
        ? `Your online shop is free for ${daysText(onlineShop.days)} more.`
        : `Your online shop is free for ${daysText(onlineShop.days)} more. To keep it open after that, choose the Business plan.`,
      cta: 'Choose a plan',
    };
  }
  if (onlineShop.state === 'ended' && onlineShop.made) {
    return {
      tone: 'bad',
      text: inApp ? 'Your online shop is closed to customers. Your products and link are saved.' : 'Your free month of the online shop has ended, so customers cannot open it. Your products and link are saved. Choose the Business plan to open it again.',
      cta: 'Choose a plan',
    };
  }
  return null;
}

// The plan line on the Settings page: { title, detail, tone }
export function planLine(sub, onlineShop, inApp) {
  if (!sub) return null;
  let title;
  let detail;
  let tone = 'good';
  if (sub.state === 'active') {
    title = `${sub.planName} plan`;
    detail = `Runs until ${formatDate(sub.endsAt)} (${daysText(sub.daysLeft)} left).`;
    if (sub.daysLeft <= 5) tone = 'warn';
  } else if (sub.state === 'trialing') {
    title = `${sub.planName} plan (free trial)`;
    detail = `The trial ends ${formatDate(sub.endsAt)} (${daysText(sub.daysLeft)} left).`;
    if (sub.daysLeft <= 5) tone = 'warn';
  } else {
    title = 'Free plan';
    if (sub.state === 'expired') {
      detail = `Your ${sub.lastPaidPlan ? `${sub.lastPaidPlan.charAt(0).toUpperCase()}${sub.lastPaidPlan.slice(1)} ` : ''}plan has ended. Nothing was deleted.`;
      tone = 'bad';
    } else if (sub.trialUsed && sub.state === 'trial_ended') {
      detail = 'Your free trial has ended. Nothing was deleted.';
      tone = 'warn';
    } else {
      detail = sub.limits && sub.limits.stocks != null ? `Up to ${limitText(sub.limits.stocks)} units in stock, owner account only.` : 'The Free plan.';
    }
  }
  if (onlineShop && onlineShop.state === 'trial') detail += ` Online shop: free for ${daysText(onlineShop.days)} more.`;
  else if (onlineShop && onlineShop.state === 'ended' && onlineShop.made) detail += ' Online shop: closed to customers.';
  return { title, detail, tone };
}

// The strip shown at the top of every page for the administrator. null = nothing to say.
// autoRenew (optional) is what the server says about automatic renewal: when it is on, a plan that is about to
// end is not a worry (it renews by itself), but a charge that failed is.
// usage (optional) is what the business uses now ({ stocks: units in stock, staff }): the plan holds a number of units
// in stock, and the strip says so when the business is at or near that number.
export function bannerFor(sub, autoRenew, usage) {
  if (!sub) return null;
  if (sub.state === 'active' && autoRenew && autoRenew.enabled) {
    if (autoRenew.failedAttempts > 0) {
      return { tone: 'warn', text: 'We could not charge your card to renew your plan. We will try again, or you can renew it yourself.', cta: 'Fix it' };
    }
    return null;
  }
  if (sub.state !== 'active' && autoRenew && !autoRenew.enabled && autoRenew.failedAttempts >= 3) {
    return { tone: 'bad', text: 'Automatic renewal was switched off after your card was declined three times, so your plan was not renewed.', cta: 'Renew' };
  }
  // laundry and tailoring: the Free plan allows a number of orders each month, and when they are used up no new orders can be taken
  if (sub.ordersBlocked) {
    return { tone: 'bad', text: `${ordersEndedText(sub)} Choose a plan to take more ${orderNounOf(sub)} now, or wait for next month. What you already have stays here.`, cta: 'Choose a plan' };
  }
  if (sub.freeOrders) {
    const left = Math.max(0, sub.freeOrders.limit - sub.freeOrders.used);
    if (left <= 5) {
      return {
        tone: 'warn',
        text: `You have taken ${sub.freeOrders.used} of the ${sub.freeOrders.limit} ${orderNounOf(sub)} the Free plan allows this month, so ${left} ${left === 1 ? 'is' : 'are'} left.`,
        cta: 'Choose a plan',
      };
    }
  }
  if (sub.state === 'trialing' && sub.trialOrders) {
    const left = Math.max(0, sub.trialOrders.limit - sub.trialOrders.used);
    if (left <= 10) {
      return {
        tone: 'warn',
        text: `Your free trial ends after ${sub.trialOrders.limit} ${orderNounOf(sub)} (or in ${daysText(sub.daysLeft)}, if that comes first). You have taken ${sub.trialOrders.used}, so ${left} ${left === 1 ? 'is' : 'are'} left.`,
        cta: 'Choose a plan',
      };
    }
  }
  const limit = sub.limits ? sub.limits.stocks : null;
  const units = usage ? Number(usage.stocks) : NaN;
  if (limit != null && Number.isFinite(units)) {
    if (units > limit) {
      return {
        tone: 'bad',
        text: `You have ${limitText(units)} units in stock, but the ${sub.planName} plan holds up to ${limitText(limit)}. You can keep selling, but you cannot add more stock until you upgrade.`,
        cta: 'Upgrade',
      };
    }
    if (units >= limit) {
      return {
        tone: 'bad',
        text: `You have reached the ${limitText(limit)} units in stock that the ${sub.planName} plan holds. Upgrade to add more stock.`,
        cta: 'Upgrade',
      };
    }
    if (limit > 0 && units >= limit * 0.9) {
      return {
        tone: 'warn',
        text: `You are using ${limitText(units)} of the ${limitText(limit)} units in stock that the ${sub.planName} plan holds.`,
        cta: 'Upgrade',
      };
    }
  }
  if (sub.state === 'trialing' && sub.daysLeft <= 5) {
    return {
      tone: 'warn',
      text: `Your free trial of the ${sub.planName} plan ends in ${daysText(sub.daysLeft)}.`,
      cta: 'Choose a plan',
    };
  }
  if (sub.state === 'active' && sub.daysLeft <= 5) {
    return {
      tone: 'warn',
      text: `Your ${sub.planName} plan ends in ${daysText(sub.daysLeft)}.`,
      cta: 'Renew',
    };
  }
  if (sub.trialUsed && sub.state === 'trial_ended') {
    return { tone: 'warn', text: 'Your 30-day free trial has ended, so you are on the Free plan. Nothing was deleted. Choose a plan to get everything back.', cta: 'Choose a plan' };
  }
  if (sub.state === 'expired') {
    const staff = sub.limits.staff === 0 ? 'no staff accounts' : `${limitText(sub.limits.staff)} staff`;
    return {
      tone: 'bad',
      text: `You are on the Free plan (up to ${limitText(sub.limits.stocks)} units in stock, ${staff}).`,
      cta: 'See plans',
    };
  }
  return null;
}

// What the plan card says about its limits
// For a business that counts orders (opts.orderNoun, e.g. 'laundry orders') the stock line is about orders instead, since it holds no stock.
export function planLines(plan, opts = {}) {
  if (opts.orderNoun) {
    let orders;
    if (plan.key !== 'free') orders = `Unlimited ${opts.orderNoun}`;
    else if (plan.limits.orders != null) orders = `Up to ${plan.limits.orders} ${opts.orderNoun} a month`;
    else orders = `A limited number of ${opts.orderNoun} each month`;
    let staffLine;
    if (plan.limits.staff === 0) staffLine = 'No staff accounts (just you)';
    else if (plan.limits.staff == null) staffLine = 'Unlimited staff accounts';
    else staffLine = `Up to ${plan.limits.staff} staff accounts`;
    return [
      { text: orders, included: true },
      { text: staffLine, included: plan.limits.staff !== 0 },
      { text: 'Customers, receipts and payments', included: true },
      { text: plan.features.onlineShop ? 'Your own online shop link, yours to keep' : 'Online shop link free for the first month', included: true },
      { text: 'Activity log: who did what', included: Boolean(plan.features.activityLog) },
    ];
  }
  const stocks = plan.limits.stocks == null ? 'Unlimited stock' : `Up to ${limitText(plan.limits.stocks)} units in stock`;
  let staff;
  if (plan.limits.staff === 0) staff = 'No staff accounts (just you)';
  else if (plan.limits.staff == null) staff = 'Unlimited staff accounts';
  else staff = `Up to ${plan.limits.staff} staff accounts`;
  return [
    { text: stocks, included: true },
    { text: staff, included: plan.limits.staff !== 0 },
    { text: 'Sales, returns, customers, receipts and statements', included: true },
    { text: plan.features.onlineShop ? 'Your own online shop link, yours to keep' : 'Online shop link free for the first month', included: true },
    { text: 'Activity log: who did what', included: Boolean(plan.features.activityLog) },
  ];
}

// "₦10,000 a year, ₦2,000 less than paying monthly"
export function yearlySaving(plan) {
  return Math.max(0, plan.monthly * 12 - plan.yearly);
}

export function priceText(plan, interval) {
  return plan[interval] === 0 ? 'Free' : formatMoney(plan[interval]);
}

const CARD_BRANDS = { visa: 'Visa', mastercard: 'Mastercard', verve: 'Verve', amex: 'American Express' };

// "Visa ending 4081" (and when it expires, if known: "expires 12/30")
export function cardText(card) {
  if (!card || !card.last4) return '';
  const brand = CARD_BRANDS[String(card.brand || '').toLowerCase()] || 'Card';
  let text = `${brand} ending ${card.last4}`;
  if (card.expMonth && card.expYear) {
    const mm = String(card.expMonth).padStart(2, '0');
    const yy = String(card.expYear).slice(-2);
    text += ` (expires ${mm}/${yy})`;
  }
  return text;
}

// What to say about charges that failed, when there is something to say. null = nothing.
export function autoRenewNotice(autoRenew) {
  if (!autoRenew || !autoRenew.failedAttempts) return null;
  const why = autoRenew.lastFailure ? ` (${autoRenew.lastFailure})` : '';
  if (autoRenew.enabled) {
    return {
      tone: 'warn',
      text: `We could not charge your card${why}. We will try again tomorrow (attempt ${autoRenew.failedAttempts} of 3). You can also renew yourself below.`,
    };
  }
  return {
    tone: 'bad',
    text: `Automatic renewal was switched off after your card was declined${why}. Renew below to carry on.`,
  };
}

// What to tell the person about automatic renewal right after a payment (the server's answer for that payment)
export function autoRenewResultMessage(result) {
  if (result === 'on') return { tone: 'good', text: 'Automatic renewal is on. You can turn it off any time on this page.' };
  if (result === 'unsupported') {
    return { tone: 'warn', text: 'That payment method cannot be charged again automatically, so nothing will renew by itself. Pay with a debit card to use automatic renewal.' };
  }
  return null;
}

export const PAYMENT_STATUS = {
  success: { label: 'Paid', style: 'bg-green-100 text-green-700' },
  pending: { label: 'Not completed', style: 'bg-amber-100 text-amber-700' },
  failed: { label: 'Failed', style: 'bg-red-100 text-red-700' },
  flagged: { label: 'Needs review', style: 'bg-red-100 text-red-700' },
};

// What to tell the person after we asked the server about a payment
export function outcomeMessage(outcome, planName) {
  switch (outcome) {
    case 'success':
      return { tone: 'good', text: `Payment received. Your ${planName} plan is active.` };
    case 'pending':
      return { tone: 'warn', text: 'Paystack has not confirmed this payment yet. If you were charged, wait a minute and check again.' };
    case 'failed':
      return { tone: 'bad', text: 'The payment did not go through, so you were not charged. You can try again.' };
    case 'flagged':
      return { tone: 'bad', text: 'This payment did not match what we asked for, so it was not applied. Please contact support with your payment reference.' };
    default:
      return null;
  }
}
