import React, { useEffect, useState } from 'react';
import { loadMediaBlob } from '../services/erpService';
import { useApp } from '../context/AppContext';

const GRADIENTS = [
  'from-indigo-500 to-purple-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-sky-500 to-blue-600',
  'from-rose-500 to-pink-600'
];

export default function Avatar({ name = 'U', blobId = null, previewUrl = null, size = 'md', className = '' }) {
  const { activeSchoolId, mode } = useApp();
  const [src, setSrc] = useState(previewUrl || null);

  useEffect(() => {
    let alive = true;
    if (previewUrl) {
      setSrc(previewUrl);
      return;
    }
    if (!blobId || !activeSchoolId) {
      setSrc(null);
      return;
    }
    loadMediaBlob(activeSchoolId, blobId, mode).then((url) => {
      if (alive) setSrc(url);
    });
    return () => {
      alive = false;
    };
  }, [blobId, previewUrl, activeSchoolId, mode]);

  const sizeMap = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-lg',
    xl: 'w-20 h-20 text-2xl'
  };

  const initials = String(name || 'U')
    .replace(/^(မောင်|မ|ဦး|ဒေါ်|Tr\.|Mr\.|Ms\.)\s*/i, '')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const colorIdx = String(name).charCodeAt(0) % GRADIENTS.length;

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`${sizeMap[size] || sizeMap.md} rounded-full object-cover ring-2 ring-white shadow-sm shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeMap[size] || sizeMap.md} rounded-full bg-gradient-to-br ${GRADIENTS[colorIdx]} text-white font-bold flex items-center justify-center ring-2 ring-white shadow-sm shrink-0 ${className}`}
    >
      {initials || 'U'}
    </div>
  );
}
