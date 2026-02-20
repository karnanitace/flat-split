'use client';

import React, { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactCrop, { type Crop, type PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import Button from '@/components/ui/Button';
import { Camera, Upload, Image as ImageIcon, X, Crop as CropIcon, Check } from 'lucide-react';

interface BillUploaderProps {
  onUpload: (file: File) => Promise<void>;
  loading: boolean;
}

type UploaderStep = 'pick' | 'crop' | 'confirm';

/**
 * Maximum dimension (width or height) for images sent to the AI.
 * Phone cameras produce 4000-5000px images which create huge base64 payloads.
 * 2048px is more than enough for receipt text recognition.
 */
const MAX_IMAGE_DIMENSION = 2048;
const JPEG_QUALITY = 0.85;

/**
 * Compress and resize an image file to reduce payload size for mobile uploads.
 * A typical phone photo (10-15MB) becomes ~200-500KB after this.
 */
function compressImage(file: File): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;

      // Downscale if larger than max dimension
      if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
        const ratio = Math.min(MAX_IMAGE_DIMENSION / width, MAX_IMAGE_DIMENSION / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          resolve(new File([blob!], file.name, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        JPEG_QUALITY
      );
    };
    img.src = URL.createObjectURL(file);
  });
}

/**
 * Convert a crop selection on an image element to a compressed File blob.
 */
function getCroppedFile(
  image: HTMLImageElement,
  crop: PixelCrop,
  fileName: string
): Promise<File> {
  const canvas = document.createElement('canvas');
  const scaleX = image.naturalWidth / image.width;
  const scaleY = image.naturalHeight / image.height;

  let cropW = crop.width * scaleX;
  let cropH = crop.height * scaleY;

  // Cap output dimensions
  if (cropW > MAX_IMAGE_DIMENSION || cropH > MAX_IMAGE_DIMENSION) {
    const ratio = Math.min(MAX_IMAGE_DIMENSION / cropW, MAX_IMAGE_DIMENSION / cropH);
    cropW = Math.round(cropW * ratio);
    cropH = Math.round(cropH * ratio);
  }

  canvas.width = cropW;
  canvas.height = cropH;

  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(
    image,
    crop.x * scaleX,
    crop.y * scaleY,
    crop.width * scaleX,
    crop.height * scaleY,
    0,
    0,
    cropW,
    cropH
  );

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve(new File([blob!], fileName, { type: 'image/jpeg' }));
      },
      'image/jpeg',
      JPEG_QUALITY
    );
  });
}

export default function BillUploader({ onUpload, loading }: BillUploaderProps) {
  const [step, setStep] = useState<UploaderStep>('pick');
  const [preview, setPreview] = useState<string | null>(null);
  const [croppedPreview, setCroppedPreview] = useState<string | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [croppedFile, setCroppedFile] = useState<File | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    setOriginalFile(file);
    const reader = new FileReader();
    reader.onload = (e) => {
      setPreview(e.target?.result as string);
      setStep('crop');
      // Reset crop state for new image
      setCrop(undefined);
      setCompletedCrop(undefined);
      setCroppedPreview(null);
      setCroppedFile(null);
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleCropComplete = useCallback(async () => {
    if (!imgRef.current || !completedCrop || !originalFile) return;

    // Check if a meaningful crop was made (not just clicking without dragging)
    const hasCrop = completedCrop.width > 10 && completedCrop.height > 10;

    if (hasCrop) {
      const cropped = await getCroppedFile(
        imgRef.current,
        completedCrop,
        originalFile.name
      );
      setCroppedFile(cropped);

      // Generate preview of cropped area
      const reader = new FileReader();
      reader.onload = (e) => setCroppedPreview(e.target?.result as string);
      reader.readAsDataURL(cropped);
    } else {
      // No crop — use original
      setCroppedFile(null);
      setCroppedPreview(null);
    }

    setStep('confirm');
  }, [completedCrop, originalFile]);

  const handleSkipCrop = () => {
    setCroppedFile(null);
    setCroppedPreview(null);
    setStep('confirm');
  };

  const handleSubmit = async () => {
    let fileToUpload = croppedFile || originalFile;
    if (!fileToUpload) return;

    // If no crop was applied, compress the original (phone photos can be 10-15MB)
    if (!croppedFile && originalFile) {
      fileToUpload = await compressImage(originalFile);
    }

    await onUpload(fileToUpload);
  };

  const clearAll = () => {
    setStep('pick');
    setPreview(null);
    setCroppedPreview(null);
    setOriginalFile(null);
    setCroppedFile(null);
    setCrop(undefined);
    setCompletedCrop(undefined);
  };

  const backToCrop = () => {
    setStep('crop');
    setCroppedFile(null);
    setCroppedPreview(null);
    setCrop(undefined);
    setCompletedCrop(undefined);
  };

  return (
    <div className="space-y-4">
      <AnimatePresence mode="wait">
        {/* Step 1: Pick a file */}
        {step === 'pick' && (
          <motion.div
            key="pick"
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
        )}

        {/* Step 2: Crop */}
        {step === 'crop' && preview && (
          <motion.div
            key="crop"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="space-y-3"
          >
            {/* Instruction */}
            <div
              className="flex items-center gap-2 p-3 rounded-xl"
              style={{ background: 'rgba(108,92,231,0.08)' }}
            >
              <CropIcon size={16} style={{ color: 'var(--color-primary)' }} />
              <p className="text-xs font-medium" style={{ color: 'var(--color-primary)' }}>
                Drag to crop the receipt area, or skip to use the full image
              </p>
            </div>

            {/* Crop area */}
            <div
              className="relative rounded-2xl overflow-hidden flex justify-center"
              style={{ background: 'var(--surface)', maxHeight: '60vh' }}
            >
              <button
                onClick={clearAll}
                className="absolute top-2 right-2 z-10 w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'rgba(0,0,0,0.5)' }}
              >
                <X size={16} className="text-white" />
              </button>

              <ReactCrop
                crop={crop}
                onChange={(c) => setCrop(c)}
                onComplete={(c) => setCompletedCrop(c)}
                className="max-h-[55vh]"
              >
                <img
                  ref={imgRef}
                  src={preview}
                  alt="Receipt to crop"
                  style={{ maxHeight: '55vh', width: 'auto' }}
                  onLoad={() => {
                    // Reset crop when image loads
                    setCrop(undefined);
                    setCompletedCrop(undefined);
                  }}
                />
              </ReactCrop>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              <Button variant="secondary" fullWidth onClick={handleSkipCrop}>
                Skip Crop
              </Button>
              <Button
                fullWidth
                onClick={handleCropComplete}
                disabled={!completedCrop || completedCrop.width < 10 || completedCrop.height < 10}
              >
                <CropIcon size={16} />
                Apply Crop
              </Button>
            </div>
          </motion.div>
        )}

        {/* Step 3: Confirm & Scan */}
        {step === 'confirm' && (
          <motion.div
            key="confirm"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="space-y-4"
          >
            {/* Final preview */}
            <div className="relative rounded-2xl overflow-hidden">
              <img
                src={croppedPreview || preview || ''}
                alt="Receipt preview"
                className="w-full max-h-64 object-contain rounded-2xl"
                style={{ background: 'var(--surface)' }}
              />
              {croppedPreview && (
                <div
                  className="absolute top-2 left-2 px-2 py-1 rounded-lg text-[10px] font-bold"
                  style={{
                    background: 'rgba(108,92,231,0.85)',
                    color: 'white',
                  }}
                >
                  Cropped
                </div>
              )}
              <button
                onClick={clearAll}
                className="absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'rgba(0,0,0,0.5)' }}
              >
                <X size={16} className="text-white" />
              </button>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              <Button variant="secondary" fullWidth onClick={backToCrop}>
                <CropIcon size={16} />
                Re-crop
              </Button>
              <Button fullWidth loading={loading} onClick={handleSubmit}>
                <Check size={16} />
                Scan Receipt
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
