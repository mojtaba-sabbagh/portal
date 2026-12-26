'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowPathIcon,
  GlobeAltIcon,
  PhotoIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import type { CameraRecord } from '@/lib/camera-types';
import { CAMERA_DEVICE_TYPE } from '@/lib/camera-types';

type NvrOption = { id: number; name: string };

type Props = {
  camera: CameraRecord | null;
  nvrs: NvrOption[];
  regions: string[];
  deviceTypes: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

type AssignmentRow = { nvrId: string; channel: string };

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20';

function macPreviewName(rawMac: string): string | null {
  const hex = rawMac.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (hex.length !== 12) return null;
  return `${hex.match(/.{2}/g)!.join('-')}.jpg`;
}

export default function CameraFormModal({ camera, nvrs, regions, deviceTypes, onClose, onSaved }: Props) {
  const [name, setName] = useState(camera?.name ?? '');
  const [ip, setIp] = useState(camera?.ip ?? '');
  const [mac, setMac] = useState(camera?.mac ?? '');
  const [status, setStatus] = useState(camera?.status ?? 'On');
  const [deviceType, setDeviceType] = useState(camera?.deviceType ?? CAMERA_DEVICE_TYPE);
  const [brand, setBrand] = useState(camera?.brand ?? '');
  const [megapixel, setMegapixel] = useState(camera?.megapixel !== null && camera?.megapixel !== undefined ? String(camera.megapixel) : '');
  const [region, setRegion] = useState(camera?.region ?? '');
  const [notes, setNotes] = useState(camera?.notes ?? '');
  const [assignments, setAssignments] = useState<AssignmentRow[]>(
    (camera?.nvrs ?? []).map((assignment) => ({
      nvrId: String(assignment.nvrId),
      channel: assignment.channel !== null ? String(assignment.channel) : '',
    })),
  );

  const [freeIps, setFreeIps] = useState<string[]>([]);
  const [loadingIps, setLoadingIps] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(camera?.imagePath ?? null);
  const [removeImage, setRemoveImage] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const isEdit = Boolean(camera);

  useEffect(() => {
    let cancelled = false;
    setLoadingIps(true);
    fetch('/api/cameras/free-ips', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.freeIps) setFreeIps(json.freeIps as string[]);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingIps(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!imageFile) return;
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    setRemoveImage(false);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, saving]);

  const availableIps = useMemo(() => {
    const list = [...freeIps];
    if (camera?.ip && !list.includes(camera.ip)) list.unshift(camera.ip);
    return list;
  }, [freeIps, camera?.ip]);

  const addAssignment = () => {
    const used = new Set(assignments.map((row) => row.nvrId));
    const next = nvrs.find((nvr) => !used.has(String(nvr.id)));
    setAssignments((prev) => [...prev, { nvrId: next ? String(next.id) : '', channel: '' }]);
  };

  const updateAssignment = (index: number, patch: Partial<AssignmentRow>) => {
    setAssignments((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const removeAssignment = (index: number) => {
    setAssignments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleImageChange = (file: File | null) => {
    setError('');
    if (!file) {
      setImageFile(null);
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setError('فرمت تصویر مجاز نیست (JPG، PNG، WEBP یا GIF).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('حجم تصویر باید کمتر از ۵ مگابایت باشد.');
      return;
    }
    setImageFile(file);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('نام دستگاه الزامی است.');
      return;
    }
    if (assignments.some((row) => !row.nvrId)) {
      setError('در ردیف‌های NVR، یک NVR انتخاب کنید یا ردیف خالی را حذف کنید.');
      return;
    }
    for (const assignment of assignments) {
      if (assignment.channel.trim() !== '' && !/^\d+$/.test(assignment.channel.trim())) {
        setError('شماره کانال باید عدد صحیح باشد.');
        return;
      }
    }

    const payload = {
      name: name.trim(),
      ip: ip.trim() || null,
      mac: mac.trim() || null,
      status,
      deviceType: deviceType.trim() || CAMERA_DEVICE_TYPE,
      brand: brand.trim() || null,
      megapixel: megapixel.trim() === '' ? null : megapixel.trim(),
      region: region.trim() || null,
      notes: notes.trim() || null,
      nvrs: assignments.map((row) => ({
        nvrId: Number(row.nvrId),
        channel: row.channel.trim() === '' ? null : Number(row.channel.trim()),
      })),
      removeImage,
    };

    const formData = new FormData();
    formData.append('payload', JSON.stringify(payload));
    if (imageFile) formData.append('image', imageFile);

    setSaving(true);
    try {
      const res = await fetch(isEdit ? `/api/cameras/${camera!.id}` : '/api/cameras', {
        method: isEdit ? 'PUT' : 'POST',
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'خطا در ذخیره اطلاعات دوربین');
        return;
      }
      onSaved(isEdit ? 'اطلاعات دستگاه به‌روزرسانی شد.' : 'دستگاه جدید ثبت شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ذخیره اطلاعات دوربین');
    } finally {
      setSaving(false);
    }
  };

  const imageNamePreview = macPreviewName(mac);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="mx-auto my-4 w-full max-w-3xl rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">
            {isEdit ? `ویرایش دستگاه: ${camera?.name}` : 'ثبت دستگاه جدید'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="بستن"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-5 py-5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="cam-name">
                نام دستگاه <span className="text-rose-500">*</span>
              </label>
              <input
                id="cam-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputClass}
                placeholder="مثلاً دوربین ورودی"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="cam-ip">
                آدرس IP
              </label>
              <input
                id="cam-ip"
                value={ip}
                onChange={(event) => setIp(event.target.value)}
                list="camera-free-ip-list"
                dir="ltr"
                className={`${inputClass} font-mono`}
                placeholder="192.168.30.x"
              />
              <datalist id="camera-free-ip-list">
                {availableIps.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="cam-mac">
                آدرس MAC
              </label>
              <input
                id="cam-mac"
                value={mac}
                onChange={(event) => setMac(event.target.value)}
                dir="ltr"
                className={`${inputClass} font-mono`}
                placeholder="F0:00:01:08:F0:83"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="cam-status">
                وضعیت
              </label>
              <select
                id="cam-status"
                value={status}
                onChange={(event) => setStatus(event.target.value as CameraStatus)}
                className={inputClass}
              >
                <option value="On">فعال (On)</option>
                <option value="Off">غیرفعال (Off)</option>
                <option value="Unknown">نامشخص</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="cam-region">
                منطقه
              </label>
              <input
                id="cam-region"
                value={region}
                onChange={(event) => setRegion(event.target.value)}
                list="camera-region-list"
                className={inputClass}
                placeholder="مثلاً خط تولید ۱"
              />
              <datalist id="camera-region-list">
                {regions.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="cam-device-type">
                نوع دستگاه
              </label>
              <input
                id="cam-device-type"
                value={deviceType}
                onChange={(event) => setDeviceType(event.target.value)}
                className={inputClass}
                placeholder="Camera"
                list="cam-device-type-list"
              />
              <datalist id="cam-device-type-list">
                {Array.from(
                  new Set([
                    CAMERA_DEVICE_TYPE,
                    'NVR',
                    'Router',
                    'Switch',
                    ...deviceTypes,
                  ]),
                ).map((type) => (
                  <option key={type} value={type} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="cam-brand">
                برند
              </label>
              <input
                id="cam-brand"
                value={brand}
                onChange={(event) => setBrand(event.target.value)}
                className={inputClass}
                placeholder="مثلاً Hikvision"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="cam-megapixel">
                مگاپیکسل
              </label>
              <input
                id="cam-megapixel"
                value={megapixel}
                onChange={(event) => setMegapixel(event.target.value)}
                inputMode="decimal"
                className={inputClass}
                placeholder="مثلاً 2"
              />
            </div>
          </div>

          {/* Free IPs helper */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <GlobeAltIcon className="h-4 w-4 text-blue-600" />
                IPهای خالی استخر {loadingIps ? '(در حال دریافت...)' : `(${freeIps.length.toLocaleString('fa-IR')} مورد)`}
              </p>
              <span className="text-[11px] text-slate-400">برای انتخاب، روی IP کلیک کنید</span>
            </div>
            {freeIps.length > 0 ? (
              <div className="mt-2 flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
                {freeIps.slice(0, 60).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setIp(value)}
                    dir="ltr"
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] transition ${
                      ip === value
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-blue-400 hover:text-blue-700'
                    }`}
                  >
                    {value}
                  </button>
                ))}
                {freeIps.length > 60 && (
                  <span className="px-1 py-1 text-[11px] text-slate-400">
                    و {freeIps.length - 60} مورد دیگر...
                  </span>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-400">
                {loadingIps ? 'در حال بارگذاری IPهای خالی...' : 'IP خالی در استخر وجود ندارد.'}
              </p>
            )}
          </div>

          {/* NVR assignments */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-slate-700">NVRها و شماره کانال</h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  یک دوربین می‌تواند روی چند NVR ثبت شده باشد.
                </p>
              </div>
              <button
                type="button"
                onClick={addAssignment}
                disabled={nvrs.length === 0 || assignments.length >= nvrs.length}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                افزودن به NVR
              </button>
            </div>

            {nvrs.length === 0 && (
              <p className="rounded-lg border border-dashed border-slate-300 px-3 py-3 text-xs text-slate-500">
                هنوز NVRی تعریف نشده است. از بخش «مدیریت NVRها» NVR اضافه کنید.
              </p>
            )}

            {assignments.length === 0 && nvrs.length > 0 && (
              <p className="rounded-lg border border-dashed border-slate-300 px-3 py-3 text-xs text-slate-500">
                این دوربین روی هیچ NVRی ثبت نشده است.
              </p>
            )}

            <div className="space-y-2">
              {assignments.map((row, index) => (
                <div key={index} className="flex items-center gap-2">
                  <select
                    value={row.nvrId}
                    onChange={(event) => updateAssignment(index, { nvrId: event.target.value })}
                    className={`${inputClass} flex-1`}
                    aria-label="انتخاب NVR"
                  >
                    <option value="">انتخاب NVR...</option>
                    {nvrs.map((nvr) => (
                      <option key={nvr.id} value={String(nvr.id)}>
                        {nvr.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={row.channel}
                    onChange={(event) => updateAssignment(index, { channel: event.target.value })}
                    inputMode="numeric"
                    className={`${inputClass} w-28`}
                    placeholder="کانال"
                    aria-label="شماره کانال"
                  />
                  <button
                    type="button"
                    onClick={() => removeAssignment(index)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="حذف ردیف NVR"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Image upload */}
          <div>
            <h3 className="mb-2 text-xs font-semibold text-slate-700">تصویر دوربین</h3>
            <div className="flex flex-wrap items-start gap-4 rounded-xl border border-slate-200 p-3">
              <div className="grid h-24 w-32 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                {imagePreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imagePreview} alt="پیش‌نمایش تصویر دوربین" className="h-full w-full object-cover" />
                ) : (
                  <PhotoIcon className="h-8 w-8 text-slate-300" />
                )}
              </div>
              <div className="min-w-[200px] flex-1 space-y-2">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(event) => handleImageChange(event.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-medium file:text-blue-700 hover:file:bg-blue-100"
                />
                <p className="text-[11px] leading-5 text-slate-500">
                  تصویر در پوشه <code dir="ltr" className="rounded bg-slate-100 px-1">public/cameras</code> با نام MAC
                  ذخیره می‌شود
                  {imageNamePreview ? (
                    <>
                      : <code dir="ltr" className="rounded bg-slate-100 px-1">{imageNamePreview}</code>
                    </>
                  ) : (
                    ' (برای نام‌گذاری، MAC را وارد کنید).'
                  )}
                  {' '}حداکثر ۵ مگابایت.
                </p>
                {(imagePreview || camera?.imagePath) && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageFile(null);
                      setImagePreview(null);
                      setRemoveImage(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    حذف تصویر
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="cam-notes">
              توضیحات
            </label>
            <textarea
              id="cam-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              className={inputClass}
              placeholder="یادداشت اختیاری..."
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving && <ArrowPathIcon className="h-4 w-4 animate-spin" />}
              {saving ? 'در حال ذخیره...' : isEdit ? 'ذخیره تغییرات' : 'ثبت دستگاه'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Local alias so the status cast above stays readable without importing the type twice.
type CameraStatus = CameraRecord['status'];
