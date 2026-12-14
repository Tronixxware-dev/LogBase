'use client';

import { useEffect, useRef, useState } from 'react';

// The twelve flat pictures a business can choose instead of a logo. The keys match the backend (utils/avatars.js).
export const AVATARS = [
  { key: 'shop', emoji: '🏪', colour: '#00a63e' },
  { key: 'phone', emoji: '📱', colour: '#2563eb' },
  { key: 'laptop', emoji: '💻', colour: '#7c3aed' },
  { key: 'shirt', emoji: '👕', colour: '#e11d48' },
  { key: 'scissors', emoji: '✂️', colour: '#ea580c' },
  { key: 'wrench', emoji: '🔧', colour: '#0d9488' },
  { key: 'cart', emoji: '🛒', colour: '#16a34a' },
  { key: 'box', emoji: '📦', colour: '#ca8a04' },
  { key: 'tag', emoji: '🏷️', colour: '#db2777' },
  { key: 'bag', emoji: '👜', colour: '#0891b2' },
  { key: 'food', emoji: '🍽️', colour: '#dc2626' },
  { key: 'laundry', emoji: '🧺', colour: '#4f46e5' },
];

const LETTER_COLOURS = ['#0d9488', '#7c3aed', '#e11d48', '#ea580c', '#2563eb', '#16a34a'];
function letterColour(name) {
  let h = 0;
  for (const ch of String(name || '?')) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return LETTER_COLOURS[h % LETTER_COLOURS.length];
}

export const avatarOf = (key) => AVATARS.find((a) => a.key === key) || null;

// The avatar a business gets when it has not picked a picture: one that fits its kind of business.
const TYPE_AVATAR = { phone_shop: 'phone', retail: 'shop', laundromat: 'laundry', repair: 'wrench', tailor: 'scissors' };
export const defaultAvatarFor = (type) => TYPE_AVATAR[type] || 'shop';

// A raised, glossy "3D" finish: a light spot at the top-left, a darker rim at the bottom and a soft shadow underneath.
const RAISED = {
  backgroundImage: 'radial-gradient(circle at 30% 22%, rgb(255 255 255 / 0.55), rgb(255 255 255 / 0) 55%)',
  boxShadow: 'inset 0 -3px 5px rgb(0 0 0 / 0.28), inset 0 2px 3px rgb(255 255 255 / 0.55), 0 3px 6px rgb(0 0 0 / 0.25)',
};

// A business's round picture: its logo, else the avatar it chose, else the avatar that fits its kind of business.
export default function BusinessMark({ logoUrl, avatar, businessType, className = 'h-10 w-10 text-base' }) {
  if (logoUrl) {
    return (
      <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ${className}`} style={{ boxShadow: '0 3px 6px rgb(0 0 0 / 0.25)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="" className="h-full w-full object-contain p-0.5" />
      </span>
    );
  }
  const a = avatarOf(avatar) || avatarOf(defaultAvatarFor(businessType));
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`}
      style={{ backgroundColor: a.colour, containerType: 'inline-size', ...RAISED }}
      aria-hidden="true"
    >
      <span style={{ fontSize: '52cqw', filter: 'drop-shadow(0 2px 1.5px rgb(0 0 0 / 0.35))' }} className="leading-none">{a.emoji}</span>
    </span>
  );
}

// The grid of twelve avatars: tap one to choose it, tap it again to clear it.
export function AvatarGrid({ value, onChange, disabled = false }) {
  return (
    <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Choose a picture for your business">
      {AVATARS.map((a) => {
        const on = value === a.key;
        return (
          <button
            key={a.key}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={a.key}
            disabled={disabled}
            onClick={() => onChange(on ? '' : a.key)}
            className={`flex aspect-square items-center justify-center rounded-full text-xl transition active:scale-95 disabled:opacity-50 ${on ? 'ring-2 ring-[#00c950] ring-offset-2 ring-offset-white dark:ring-offset-black' : ''}`}
            style={{ backgroundColor: a.colour }}
          >
            <span className="leading-none">{a.emoji}</span>
          </button>
        );
      })}
    </div>
  );
}

export const MAX_LOGO_BYTES = 3 * 1024 * 1024;
export const logoProblem = (file) => {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return 'Choose a JPG, PNG or WebP picture';
  if (file.size > MAX_LOGO_BYTES) return 'The logo must be smaller than 3 MB';
  return '';
};

// The "Your business picture" block on the sign-up form. It only collects the choice: the parent sends it once the account exists.
// value = { file: File|null, avatar: '' }
export function BusinessPictureField({ value, onChange, businessType, inApp }) {
  const uploadRef = useRef(null);
  const cameraRef = useRef(null);
  const [preview, setPreview] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!value.file) return setPreview('');
    const url = URL.createObjectURL(value.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value.file]);

  function pick(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const bad = logoProblem(file);
    setProblem(bad);
    if (!bad) onChange({ file, avatar: '' });
  }

  const btn = 'inline-flex h-10 items-center justify-center rounded-xl border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700 transition active:scale-95';

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <p className="text-sm font-medium text-gray-700">Your business picture</p>
      <p className="mt-0.5 text-xs text-gray-500">Upload your logo or pick an avatar. You can change it later in Settings.</p>
      <div className="mt-3 flex items-center gap-3">
        <BusinessMark logoUrl={preview} avatar={value.avatar} businessType={businessType} className="h-16 w-16 text-2xl" />
        <div className="flex flex-wrap gap-2">
          <input ref={uploadRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="sr-only" aria-label="Choose a logo picture" />
          <button type="button" onClick={() => uploadRef.current && uploadRef.current.click()} className={btn}>
            {value.file ? 'Change logo' : 'Upload your logo'}
          </button>
          {inApp && (
            <>
              <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={pick} className="sr-only" aria-label="Take a photo" />
              <button type="button" onClick={() => cameraRef.current && cameraRef.current.click()} className={btn}>
                Take a photo
              </button>
            </>
          )}
          {value.file && (
            <button type="button" onClick={() => onChange({ file: null, avatar: '' })} className={`${btn} text-red-600`}>
              Remove
            </button>
          )}
        </div>
      </div>
      {problem && <p className="mt-2 text-xs text-red-600">{problem}</p>}
      <p className="mb-2 mt-4 text-xs font-medium text-gray-500">or pick an avatar</p>
      <AvatarGrid value={value.file ? '' : value.avatar} onChange={(avatar) => onChange({ file: null, avatar })} />
      <p className="mt-3 text-xs text-gray-400">Skip it and we pick a picture that fits your kind of business.</p>
    </div>
  );
}
