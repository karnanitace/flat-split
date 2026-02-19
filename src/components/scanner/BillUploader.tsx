'use client';

import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Button from '@/components/ui/Button';
import { Camera, Upload, Image as ImageIcon, X } from 'lucide-react';

interface BillUploaderProps {
  onUpload: (file: File) => Promise<void>;
  loading: boolean;
}

export default function BillUploader({ onUpload, loading }: BillUploaderProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleSubmit = async () => {
    if (selectedFile) {
      await onUpload(selectedFile);
    }
  };

  const clearPreview = () => {
    setPreview(null);
    setSelectedFile(null);
  };

  return (
    <div className="space-y-4">
      <AnimatePresence mode="wait">
        {!preview ? (
          <motion.div
            key="upload"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {/* Drop Zone */}
            <div
              className={`relative rounded-3xl border-2 border-dashed p-8 text-center transition-all ${
                dragActive ? 'scale-[1.02]' : ''
              }`}
              style={{
                borderColor: dragActive ? 'var(--color-primary)' : 'var(--border)',
                background: dragActive ? 'rgba(108,92,231,0.05)' : 'var(--surface)',
              }}
              onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
            >
              <div
                className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center"
                style={{ background: 'rgba(108,92,231,0.1)' }}
              >
                <Camera size={28} style={{ color: 'var(--color-primary)' }} />
              </div>
              <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text)' }}>
                Scan your receipt
              </p>
              <p className="text-xs mb-4" style={{ color: 'var(--muted)' }}>
                Take a photo or upload an image of your receipt
              </p>

              <div className="flex gap-2 justify-center">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={16} />
                  Upload Photo
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const input = fileInputRef.current;
                    if (input) {
                      input.setAttribute('capture', 'environment');
                      input.click();
                      input.removeAttribute('capture');
                    }
                  }}
                >
                  <Camera size={16} />
                  Camera
                </Button>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleFile(e.target.files[0]);
              }}
            />

            {/* Supported formats */}
            <p className="text-[10px] text-center mt-3" style={{ color: 'var(--muted)' }}>
              Supports JPG, PNG, WebP · Max 10 MB · German receipts optimized
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="preview"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="space-y-4"
          >
            {/* Preview */}
            <div className="relative rounded-2xl overflow-hidden">
              <img
                src={preview}
                alt="Receipt preview"
                className="w-full max-h-64 object-contain rounded-2xl"
                style={{ background: 'var(--surface)' }}
              />
              <button
                onClick={clearPreview}
                className="absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'rgba(0,0,0,0.5)' }}
              >
                <X size={16} className="text-white" />
              </button>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              <Button variant="secondary" fullWidth onClick={clearPreview}>
                <ImageIcon size={16} />
                Change
              </Button>
              <Button fullWidth loading={loading} onClick={handleSubmit}>
                <Upload size={16} />
                Scan Receipt
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
