'use client';

import React, { useState, useRef, useCallback } from 'react';
import ReactCrop, { type Crop, type PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import Button from '@/components/ui/Button';
import { Camera, Upload, X, Crop as CropIcon, Check } from 'lucide-react';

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

  const iconProps = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;

  return (
    <div className="stack">
      {step === 'pick' && (
        <div className="stack stack--tight">
          <div
            className={`dropzone ${dragActive ? 'dropzone--active' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
          >
            <h2>Scan your receipt</h2>
            <p className="text-ink-2">Take a photo or upload an image of your receipt.</p>

            <div className="flex flex-wrap gap-2 mt-2">
              <Button type="button" onClick={() => fileInputRef.current?.click()}>
                <Upload {...iconProps} />
                Upload photo
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const input = fileInputRef.current;
                  if (input) {
                    input.setAttribute('capture', 'environment');
                    input.click();
                    input.removeAttribute('capture');
                  }
                }}
              >
                <Camera {...iconProps} />
                Camera
              </Button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            aria-label="Receipt image"
            onChange={(e) => {
              if (e.target.files?.[0]) handleFile(e.target.files[0]);
            }}
          />

          <p className="text-sm text-muted">
            Supports JPG, PNG and WebP up to 10&nbsp;MB. German receipts optimized.
          </p>
        </div>
      )}

      {step === 'crop' && preview && (
        <div className="stack stack--tight">
          <p className="text-sm text-ink-2">Drag to crop the receipt area, or skip to use the full image.</p>

          <div className="frame" style={{ maxHeight: '60vh' }}>
            <button type="button" onClick={clearAll} className="icon-btn icon-btn--overlay" aria-label="Remove image">
              <X {...iconProps} />
            </button>

            <ReactCrop
              crop={crop}
              onChange={(c) => setCrop(c)}
              onComplete={(c) => setCompletedCrop(c)}
              className="max-h-[55vh]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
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

          <div className="steps-actions">
            <Button variant="secondary" fullWidth onClick={handleSkipCrop}>
              Skip crop
            </Button>
            <Button
              fullWidth
              onClick={handleCropComplete}
              disabled={!completedCrop || completedCrop.width < 10 || completedCrop.height < 10}
            >
              <CropIcon {...iconProps} />
              Apply crop
            </Button>
          </div>
        </div>
      )}

      {step === 'confirm' && (
        <div className="stack stack--tight">
          <div className="frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={croppedPreview || preview || ''}
              alt="Receipt preview"
              className="w-full max-h-64 object-contain"
            />
            {croppedPreview && <span className="tag frame__tag">Cropped</span>}
            <button type="button" onClick={clearAll} className="icon-btn icon-btn--overlay" aria-label="Remove image">
              <X {...iconProps} />
            </button>
          </div>

          <div className="steps-actions">
            <Button variant="secondary" fullWidth onClick={backToCrop}>
              <CropIcon {...iconProps} />
              Re-crop
            </Button>
            <Button fullWidth loading={loading} onClick={handleSubmit}>
              {!loading && <Check {...iconProps} />}
              Scan receipt
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
