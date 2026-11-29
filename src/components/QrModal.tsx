'use client';

import { useEffect, useState } from 'react';
import { X, Copy, Check } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

interface Props {
  code: string;
  onClose: () => void;
}

export default function QrModal({ code, onClose }: Props) {
  const [inviteUrl, setInviteUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const origin = (process.env.NEXT_PUBLIC_APP_URL || window.location.origin).replace(
      '://localhost:',
      '://127.0.0.1:'
    );
    setInviteUrl(`${origin}/lobby?code=${code}`);
  }, [code]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: select text
    }
  }

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/70 z-50" onClick={onClose} />

      {/* Modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="relative w-full max-w-xs rounded-2xl bg-[#171A1D] border border-zinc-800 p-6 flex flex-col items-center gap-5">
          {/* Close */}
          <button
            onClick={onClose}
            className="absolute right-4 top-4 text-zinc-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Room code */}
          <div className="text-center">
            <p className="text-xs font-mono uppercase tracking-widest text-zinc-500 mb-1">
              Room Code
            </p>
            <p className="text-5xl font-mono font-bold text-[#E2FF32] tracking-[0.25em]">
              {code}
            </p>
          </div>

          {/* QR Code */}
          {inviteUrl && (
            <div className="rounded-xl bg-white p-3">
              <QRCodeSVG
                value={inviteUrl}
                size={180}
                bgColor="#ffffff"
                fgColor="#101214"
                level="M"
              />
            </div>
          )}

          <p className="text-xs text-zinc-500 font-mono text-center px-2">
            Scan to join or share the link
          </p>

          {/* Copy button */}
          <button
            onClick={handleCopy}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#E2FF32] py-3 text-sm font-semibold text-black hover:brightness-95"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Invite Link
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );
}
