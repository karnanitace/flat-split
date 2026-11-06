'use client';

import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatCurrency } from '@/lib/balances';
import { SAMPLE_IBAN, buildPaymentQr, buildPurpose, formatIban } from '@/lib/sepaPayment';
import BottomSheet from '@/components/ui/BottomSheet';
import Button, { buttonClass } from '@/components/ui/Button';
import Money from '@/components/ui/Money';
import Notice from '@/components/ui/Notice';

interface SettleTarget {
  to: string;
  amount: number;
}

interface SettleBodyProps {
  target: SettleTarget;
  recipientName: string;
  groupName: string;
  onRecord: (toUserId: string, amount: number) => Promise<void>;
}

type BankDetails =
  | { status: 'loading' | 'missing' | 'error' }
  | { status: 'ready'; iban: string; accountHolder: string };

function SettleBody({ target, recipientName, groupName, onRecord }: SettleBodyProps) {
  const supabase = useMemo(() => createClient(), []);
  const [bank, setBank] = useState<BankDetails>({ status: 'loading' });
  const [qr, setQr] = useState<{ image: string; purpose: string } | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    let cancelled = false;

    // Read fresh each time, so a recently changed IBAN is never paid to the old one
    supabase
      .from('payment_details')
      .select('iban, account_holder')
      .eq('user_id', target.to)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setBank({ status: 'error' });
        } else if (data) {
          setBank({ status: 'ready', iban: data.iban, accountHolder: data.account_holder });
        } else {
          setBank({ status: 'missing' });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [supabase, target.to]);

  const showQr = async () => {
    if (bank.status !== 'ready') return;
    setQrError(null);

    const purpose = buildPurpose(recipientName, groupName);
    const { payload, error } = buildPaymentQr({
      accountHolder: bank.accountHolder,
      iban: bank.iban,
      amount: target.amount,
      purpose,
    });

    if (error !== null) {
      setQrError(error);
      return;
    }

    try {
      const image = await QRCode.toDataURL(payload, {
        errorCorrectionLevel: 'M', // Required by the EPC standard
        margin: 4,
        width: 512,
        color: { dark: '#000000', light: '#ffffff' },
      });
      setQr({ image, purpose });
    } catch (err) {
      console.error('QR generation failed:', err);
      setQrError('Could not create the QR code. Please try again.');
    }
  };

  const copyIban = async () => {
    if (bank.status !== 'ready') return;
    try {
      await navigator.clipboard.writeText(bank.iban);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked. The IBAN stays on screen to copy by hand.
    }
  };

  const record = async () => {
    setRecording(true);
    await onRecord(target.to, target.amount);
    setRecording(false);
  };

  if (qr && bank.status === 'ready') {
    return (
      <div className="stack">
        {bank.iban === SAMPLE_IBAN && (
          <Notice>This is a demo with a sample IBAN. Don’t send real money.</Notice>
        )}

        <div className="qr">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.image} alt={`Payment QR code for ${formatCurrency(target.amount)} to ${bank.accountHolder}`} />
        </div>

        <p className="text-sm text-ink-2">
          Screenshot or save this code, then choose photo transfer (Fotoüberweisung) in your banking app. Check the details before you confirm.
        </p>

        <dl className="setting__rows m-0">
          <div className="setting__row">
            <dt className="setting__term">To</dt>
            <dd className="setting__value m-0 whitespace-normal text-right">{bank.accountHolder}</dd>
          </div>
          <div className="setting__row">
            <dt className="setting__term">IBAN</dt>
            <dd className="setting__value m-0 whitespace-normal text-right">{formatIban(bank.iban)}</dd>
          </div>
          <div className="setting__row">
            <dt className="setting__term">Amount</dt>
            <dd className="setting__value m-0">{formatCurrency(target.amount)}</dd>
          </div>
          <div className="setting__row">
            <dt className="setting__term">Purpose</dt>
            <dd className="setting__value m-0 whitespace-normal text-right">{qr.purpose}</dd>
          </div>
        </dl>

        <div className="flex gap-2">
          <a href={qr.image} download="flatsplit-payment.png" className={`${buttonClass('secondary', 'md', true)} flex-1`}>
            <Download size={16} strokeWidth={1.75} aria-hidden="true" />
            Save image
          </a>
          <Button variant="secondary" fullWidth className="flex-1" onClick={copyIban}>
            {copied ? (
              <Check size={16} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy IBAN'}
          </Button>
        </div>

        <div className="stack stack--tight">
          <Button fullWidth loading={recording} onClick={record}>
            I’ve paid, ask {recipientName} to confirm
          </Button>
          <Button variant="ghost" fullWidth disabled={recording} onClick={() => setQr(null)}>
            Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <div>
        <Money amount={target.amount} size="hero" />
        <p className="mt-2 text-ink-2">
          Pay {recipientName} from your banking app, then record it here. The debt clears once they confirm it. FlatSplit does not move the money itself.
        </p>
      </div>

      {bank.status === 'missing' && (
        <p className="text-sm text-muted">
          {recipientName} hasn’t added bank details yet, so photo payment isn’t available.
        </p>
      )}
      {bank.status === 'error' && <Notice>Could not load bank details for photo payment.</Notice>}
      {qrError && <Notice>{qrError}</Notice>}

      <div className="stack stack--tight">
        {(bank.status === 'loading' || bank.status === 'ready') && (
          <Button fullWidth loading={bank.status === 'loading'} disabled={recording} onClick={showQr}>
            <QrCode size={18} strokeWidth={1.75} aria-hidden="true" />
            Photo payment
          </Button>
        )}
        <Button variant="secondary" fullWidth loading={recording} onClick={record}>
          Record payment
        </Button>
      </div>
    </div>
  );
}

export default function SettleSheet({
  isOpen,
  onClose,
  target,
  ...body
}: Omit<SettleBodyProps, 'target'> & {
  isOpen: boolean;
  onClose: () => void;
  target: SettleTarget | null;
}) {
  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Settle up">
      {target && <SettleBody key={target.to} target={target} {...body} />}
    </BottomSheet>
  );
}
