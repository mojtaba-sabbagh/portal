export type CameraStatus = 'On' | 'Off' | 'Unknown';

export const CAMERA_STATUSES: CameraStatus[] = ['On', 'Off', 'Unknown'];

/** Only rows/devices whose Device type is "Camera" belong to the cameras subsystem. */
export const CAMERA_DEVICE_TYPE = 'Camera';

export function isCameraDeviceType(value: string | null | undefined): boolean {
  return Boolean(value) && value!.trim().toLowerCase() === CAMERA_DEVICE_TYPE.toLowerCase();
}

export type CameraNvrAssignment = {
  id?: number;
  nvrId: number;
  nvrName?: string;
  channel: number | null;
};

export type CameraRecord = {
  id: number;
  name: string;
  ip: string | null;
  mac: string | null;
  status: CameraStatus;
  deviceType: string | null;
  brand: string | null;
  megapixel: number | null;
  region: string | null;
  imagePath: string | null;
  notes: string | null;
  createdAt?: string;
  updatedAt?: string;
  nvrs: CameraNvrAssignment[];
};

export type NvrRecord = {
  id: number;
  name: string;
  ip: string | null;
  description: string | null;
  cameraCount?: number;
  activeCount?: number;
};

export type NvrStat = {
  nvrId: number;
  name: string;
  count: number;
  active: number;
};

export type CameraStats = {
  total: number;
  active: number;
  inactive: number;
  unknown: number;
  withNvr: number;
  withoutNvr: number;
  byNvr: NvrStat[];
};

export type CameraListResponse = {
  cameras: CameraRecord[];
  filteredTotal: number;
  stats: CameraStats;
  filterOptions: {
    nvrs: { id: number; name: string }[];
    regions: string[];
    deviceTypes: string[];
  };
};

export type IpPoolEntry = {
  id: number;
  ip: string;
  note: string | null;
  usedBy: { id: number; name: string } | null;
};
