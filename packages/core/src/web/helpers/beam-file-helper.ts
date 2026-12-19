/*  Beam Format
   =================================================================================
  |   Block Name   |    Length    |           Contents                              |
   =================================================================================
  |   Signature    |    5 Bytes   | [66, 101, 97, 109, 2] : Beam + version          |
   =================================================================================
  |  Header Length |     VINT     | the size of vint will grow according to value   |
   =================================================================================

   =================================================================================
  |     Header     |  header len  |                                                 |
   =================================================================================
   ---------------------------------------------------------------------------------
  |   Metadata Len |     VINT     | indicate size of metadata                       |
   ---------------------------------------------------------------------------------
  |    Metadata    | ↖            |string                                           |
   ---------------------------------------------------------------------------------
  | svg content Len |    VINT     | indicate size of svg content block              |
   ---------------------------------------------------------------------------------
  | image source Len |     VINT   | indicate size of image source block             |
   ---------------------------------------------------------------------------------
  | Thumbnail Len |     VINT   | indicate size of Thumbnail block                   |
    --------------------------------------------------------------------------------

    Blocks:

   =================================================================================
  |   Svg Content  |  content len |         Block Containing Svg contents           |
   =================================================================================
   ---------------------------------------------------------------------------------
  |   block type   |    1 Bytes   | 0x01 for svg content                            |
   ---------------------------------------------------------------------------------
  |  string length |     VINT     | indicate size of svg string                     |
   ---------------------------------------------------------------------------------
  |   svg string   | ↖            | string                                          |
   ---------------------------------------------------------------------------------

   =================================================================================
  |  Image Source  |      ...     |         Block Containing Image Source           |
   =================================================================================
   ---------------------------------------------------------------------------------
  |   block type   |    1 Bytes   | 0x02 for svg content                            |
   ---------------------------------------------------------------------------------
  |     length     |     VINT     | indicate size of remaining block                |
   ---------------------------------------------------------------------------------
  |  Image Id Len  |    1 Byte    | Len of image id                                 |
   ---------------------------------------------------------------------------------
  |       Id       | ↖            | Image Id                                        |
   ---------------------------------------------------------------------------------
  |    Image Len   |     VINT     | Len of image                                    |
   ---------------------------------------------------------------------------------
  |      Image     | ↖            | Image Source, which can be read as Blob         |
   ---------------------------------------------------------------------------------
  |                 Repeat Image Id Len, Image Id, Image Len, Image                 |
   ---------------------------------------------------------------------------------

   =================================================================================
  |   Thumbnail    |  content len |         Block Containing Thumbnail              |
   =================================================================================
   ---------------------------------------------------------------------------------
  |   block type   |    1 Bytes   | 0x03 for Thumbnail                              |
   ---------------------------------------------------------------------------------
  |      size      |     VINT     | indicate size of image                          |
   ---------------------------------------------------------------------------------
  |      Image     | ↖            | Image binary of thumbnail (jpeg)                |
   ---------------------------------------------------------------------------------

   =================================================================================
  |   STL Source   |      ...     |    Block Containing the meshes of STL objects   |
   =================================================================================
   ---------------------------------------------------------------------------------
  |   block type   |    1 Bytes   | 0x06 (0x05 is taken by another feature)         |
   ---------------------------------------------------------------------------------
  |     length     |     VINT     | indicate size of remaining block                |
   ---------------------------------------------------------------------------------
  |    Id Length   |    1 Byte    | Len of the projection rect's id                 |
   ---------------------------------------------------------------------------------
  |       Id       | ↖            | Id, same key as the swiftray stlObjects payload |
   ---------------------------------------------------------------------------------
  |    Mesh Len    |     VINT     | Len of the STL file                             |
   ---------------------------------------------------------------------------------
  |      Mesh      | ↖            | The original STL file bytes                     |
   ---------------------------------------------------------------------------------
  |                    Repeat Id Length, Id, Mesh Len, Mesh                         |
   ---------------------------------------------------------------------------------
  ⚠️ Must stay after all standard blocks. Newer extension blocks may follow it, ordered by block
     version, so an older Beam Studio reads everything it understands before meeting an unknown.

   =================================================================================
  | Point Cloud Src|      ...     | Versioned photo-relief point clouds             |
   =================================================================================
   ---------------------------------------------------------------------------------
  |   block type   |    1 Bytes   | 0x07                                            |
   ---------------------------------------------------------------------------------
  |     length     |     VINT     | indicate size of remaining block                |
   ---------------------------------------------------------------------------------
  |      entries   |      ...     | Same repeated id + binary layout as block 6     |
   ---------------------------------------------------------------------------------
  |     binary     |      ...     | BSPC v1: XYZ Float32 LE, local millimetres      |
   ---------------------------------------------------------------------------------
  ⚠️ Must stay after block 7 for the same forward-compatibility reason as block 6 before it.

   =================================================================================
  |  Depth Source  |      ...     | Depth of photo-to-3D point clouds               |
   =================================================================================
   ---------------------------------------------------------------------------------
  |   block type   |    1 Bytes   | 0x08                                            |
   ---------------------------------------------------------------------------------
  |     length     |     VINT     | indicate size of remaining block                |
   ---------------------------------------------------------------------------------
  |      entries   |      ...     | Same repeated id + binary layout as block 6     |
   ---------------------------------------------------------------------------------
  |     binary     |      ...     | BSDM v1: depth Float32 LE + mask uint8          |
   ---------------------------------------------------------------------------------
  The point cloud itself is in block 7; this only lets it be recomputed with other parameters, so a
  reader that stops before it still opens the file with every point cloud.
  ⚠️ Must stay last.

   =================================================================================
  | MISC DATA(JSON)|  content len |    Block Containing json string of Misc. Data   |
   =================================================================================
   ---------------------------------------------------------------------------------
  |   block type   |    1 Bytes   | 0x04                                            |
   ---------------------------------------------------------------------------------
  |      size      |     VINT     | indicate size of json string                    |
   ---------------------------------------------------------------------------------
  |    content     | ↖            | json string of misc data                        |
   ---------------------------------------------------------------------------------

*/
import { Buffer } from 'buffer';

import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

import curveEngravingModeController from '@core/app/actions/canvas/curveEngravingModeController';
import Progress from '@core/app/actions/progress-caller';
import { type ResumeConfig, useResumeConfigStore } from '@core/app/components/dialogs/PrintAndCut/resumeConfigStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { type StlObject, useStlStore } from '@core/app/stores/stlStore';
import { useVariableTextState, type VariableTextState } from '@core/app/stores/variableText';
import { getBitmapVariantImage } from '@core/app/svgedit/bitmapInstances/display';
import { CANVAS_ID_ATTR, CANVAS_METADATA_CLASS } from '@core/app/svgedit/canvases/constants';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { importBvgString } from '@core/app/svgedit/operations/import/importBvg';
import { parseProjectSvg } from '@core/app/svgedit/operations/import/parseProjectSvg';
import { PHOTO_3D_ATTR, PHOTO_TO_3D_ATTR, POINT_CLOUD_ATTR, STL_ATTR } from '@core/app/svgedit/stl/constants';
import { isStlProjection } from '@core/app/svgedit/stl/getters';
import { readPhotoPlaneObjects } from '@core/app/svgedit/stl/photoPlane';
import { decodeDepthSource } from '@core/app/svgedit/stl/photoTo3d/depthSource';
import { createPointCloudGeometry, decodePointCloud } from '@core/app/svgedit/stl/pointCloud';
import { syncStlObjectsWithDom } from '@core/app/svgedit/stl/sync';
import { parseStlTransform } from '@core/app/svgedit/stl/transformAttr';
import workareaManager from '@core/app/svgedit/workarea';
import { pauseCapture } from '@core/helpers/browserCopies/signals';
import { restoreRotarySources, type RotarySources } from '@core/helpers/image/rotarySource';
import updateImageDisplay from '@core/helpers/image/updateImageDisplay';
import { hasVariableText } from '@core/helpers/variableText';
import type { CurveEngraving } from '@core/interfaces/ICurveEngraving';

interface MiscData {
  ce?: CurveEngraving;
  pnc?: ResumeConfig;
  rotarySources?: RotarySources;
  vt?: VariableTextState;
}

// Create VInt Buffer, first bit indicate continue or not, other 7 bits represent value
const valueToVIntBuffer = (value: number) => {
  const a: number[] = [];
  let remainingValue = value;

  while (remainingValue > 127) {
    const b = (remainingValue % 128) + 128;

    a.push(b);
    remainingValue = Math.floor(remainingValue / 128);
  }
  a.push(remainingValue);

  return Buffer.from(a);
};

const readVInt = (buffer: Buffer, offset = 0) => {
  let v = 0;
  let currentByte = 0;
  let currentOffset = offset;

  while (true) {
    if (currentByte >= 8 || currentOffset >= buffer.length) throw new Error('Invalid BEAM length');

    const b = buffer.readUInt8(currentOffset);

    currentOffset += 1;
    v += (b % 128) * 2 ** (7 * currentByte);
    currentByte += 1;

    if (!Number.isSafeInteger(v)) throw new Error('Invalid BEAM length');

    if (b < 128) {
      break;
    }
  }

  return {
    offset: currentOffset,
    value: v,
  };
};

const localHeaderTypeBuffer = (
  type: 'depthSource' | 'imageSource' | 'miscData' | 'pointCloudSource' | 'stlSource' | 'svgContent' | 'thumbnail',
): Buffer => {
  switch (type) {
    case 'svgContent':
      return Buffer.from([0x01]);
    case 'imageSource':
      return Buffer.from([0x02]);
    case 'thumbnail':
      return Buffer.from([0x03]);
    case 'miscData':
      return Buffer.from([0x04]);
    // 0x05 is taken by another feature under development
    case 'stlSource':
      return Buffer.from([0x06]);
    case 'pointCloudSource':
      return Buffer.from([0x07]);
    case 'depthSource':
      return Buffer.from([0x08]);
    default:
      break;
  }

  return Buffer.from([]);
};

// 1 Byte Type (0x01 for svg content) + ? bytes vint length + length bytes svg string
const generateSvgBlockBuffer = (svgString: string) => {
  const typeBuf = localHeaderTypeBuffer('svgContent');
  const svgStringBuf = Buffer.from(svgString);
  const lengthVintBuf = valueToVIntBuffer(svgStringBuf.length);

  return Buffer.concat([typeBuf, lengthVintBuf, svgStringBuf]);
};

/**
 * The repeating `id + binary` payload shared by the image source (0x02) and STL source (0x06)
 * blocks: 1 byte id length, id, vint binary length, binary.
 */
const generateBinarySourceBlockBuffer = (
  type: 'depthSource' | 'imageSource' | 'pointCloudSource' | 'stlSource',
  sources: { [id: string]: ArrayBuffer },
) => {
  const chunks: Buffer[] = [];
  let size = 0;
  const ids = Object.keys(sources);

  for (let i = 0; i < ids.length; i += 1) {
    const id = ids[i];
    const idSizeBuf = Buffer.alloc(1);
    const idBuf = Buffer.from(id);

    idSizeBuf.writeUInt8(idBuf.length, 0);

    const dataBuf = Buffer.from(sources[id]);
    const dataSizeBuf = valueToVIntBuffer(dataBuf.length);

    chunks.push(idSizeBuf, idBuf, dataSizeBuf, dataBuf);
    size += idSizeBuf.length + idBuf.length + dataSizeBuf.length + dataBuf.length;
  }

  return Buffer.concat([localHeaderTypeBuffer(type), valueToVIntBuffer(size), ...chunks]);
};

const generateThumbnailBlockBuffer = (thumbnail: ArrayBuffer): Buffer => {
  let blocBuffer = localHeaderTypeBuffer('thumbnail');
  const imageBuffer = Buffer.from(thumbnail);

  blocBuffer = Buffer.concat([blocBuffer, valueToVIntBuffer(imageBuffer.length), imageBuffer]);

  return blocBuffer;
};

const generateMiscDataBlockBuffer = (data: MiscData | string): Buffer => {
  const headerBuf = localHeaderTypeBuffer('miscData');
  const contentBuf = Buffer.from(typeof data === 'string' ? data : JSON.stringify(data));
  const lengthVintBuf = valueToVIntBuffer(contentBuf.length);

  return Buffer.concat([headerBuf, lengthVintBuf, contentBuf]);
};

/** Freeze the editor-owned blocks before decoding images or producing the file cover. */
const captureProjectExtras = () => {
  const miscData: MiscData = {};

  if (curveEngravingModeController.data) {
    miscData.ce = curveEngravingModeController.data;
  }

  if (hasVariableText()) {
    miscData.vt = useVariableTextState.getState();
  }

  const resumeConfig = useResumeConfigStore.getState().config;

  if (resumeConfig) {
    miscData.pnc = resumeConfig;
  }

  return {
    hasPhotoPlane: Boolean(document.querySelector(`#svgcontent [${PHOTO_3D_ATTR.marker}]`)),
    miscDataJSON: JSON.stringify(miscData),
    rotarySources: undefined as RotarySources | undefined,
  };
};

const generateBeamBuffer = (
  svgString: string,
  imageSources: { [id: string]: ArrayBuffer },
  thumbnail?: ArrayBuffer,
  stlSources: { [id: string]: ArrayBuffer } = {},
  pointCloudSources: { [id: string]: ArrayBuffer } = {},
  depthSources: { [id: string]: ArrayBuffer } = {},
  { hasPhotoPlane, miscDataJSON, rotarySources } = captureProjectExtras(),
): Buffer => {
  const signatureBuffer = Buffer.from([66, 101, 97, 109, 2]); // Bvg{version in uint} max to 255
  const svgBlockBuf = generateSvgBlockBuffer(svgString);
  const miscDataBuffer = generateMiscDataBlockBuffer(
    rotarySources ? { ...(JSON.parse(miscDataJSON) as MiscData), rotarySources } : miscDataJSON,
  );
  const imageSourceBlockBuffer = generateBinarySourceBlockBuffer('imageSource', imageSources);
  const hasStl = Object.keys(stlSources).length > 0;
  const hasPointCloud = Object.keys(pointCloudSources).length > 0;
  // Extension block 6 follows every standard block; newer extension blocks are appended after it.
  const stlSourceBlockBuffer = hasStl ? generateBinarySourceBlockBuffer('stlSource', stlSources) : null;
  const pointCloudSourceBlockBuffer = hasPointCloud
    ? generateBinarySourceBlockBuffer('pointCloudSource', pointCloudSources)
    : null;
  const depthSourceBlockBuffer =
    Object.keys(depthSources).length > 0 ? generateBinarySourceBlockBuffer('depthSource', depthSources) : null;
  const thumbnailBlockBuffer = thumbnail ? generateThumbnailBlockBuffer(thumbnail) : null;
  const metaData = {
    // the blocks this file actually has, so a reader can tell whether a block is missing from the
    // one that follows it
    contents: [
      1,
      2,
      ...(thumbnailBlockBuffer ? [3] : []),
      4,
      ...(stlSourceBlockBuffer ? [6] : []),
      ...(pointCloudSourceBlockBuffer ? [7] : []),
      ...(depthSourceBlockBuffer ? [8] : []),
    ],
    // read by readBeamFileInfo without parsing any block, the same way workarea is
    innerEngraving: hasStl || hasPhotoPlane || hasPointCloud || undefined,
    version: window.FLUX?.version,
  };

  const metaDataBuf = Buffer.from(JSON.stringify(metaData));
  const headerBuffer = Buffer.concat([
    valueToVIntBuffer(metaDataBuf.length),
    metaDataBuf,
    valueToVIntBuffer(svgBlockBuf.length),
    valueToVIntBuffer(imageSourceBlockBuffer.length),
    valueToVIntBuffer(thumbnailBlockBuffer?.length || 0),
    valueToVIntBuffer(miscDataBuffer.length),
    // ⚠️ the header is a fixed sequence of lengths, so block 5 — taken by another feature under
    // development — keeps its slot with a 0 even though nothing writes it here. Block 7 appends a
    // new slot rather than shifting either reserved block.
    valueToVIntBuffer(0),
    valueToVIntBuffer(stlSourceBlockBuffer?.length || 0),
    valueToVIntBuffer(pointCloudSourceBlockBuffer?.length || 0),
    valueToVIntBuffer(depthSourceBlockBuffer?.length || 0),
  ]);
  const headerSizeBuf = valueToVIntBuffer(headerBuffer.length);
  const buffer = Buffer.concat([
    signatureBuffer,
    headerSizeBuf,
    headerBuffer,
    svgBlockBuf,
    imageSourceBlockBuffer,
    thumbnailBlockBuffer || Buffer.from([]),
    miscDataBuffer,
    stlSourceBlockBuffer || Buffer.from([]),
    pointCloudSourceBlockBuffer || Buffer.from([]),
    // Always last: old readers stop safely here after preserving every block they understand.
    depthSourceBlockBuffer || Buffer.from([]),
    Buffer.from([0x00]),
  ]);

  return buffer;
};

/**
 * A .beam holding only `svgString`, with no image sources, thumbnail or misc data. Unlike
 * generateBeamBuffer it reads nothing from the open document, so it can build a file that was never
 * on the canvas.
 */
const generateSvgOnlyBeamBuffer = (svgString: string): Buffer => {
  const signatureBuffer = Buffer.from([66, 101, 97, 109, 2]);
  const svgBlockBuf = generateSvgBlockBuffer(svgString);
  const imageSourceBlockBuffer = generateBinarySourceBlockBuffer('imageSource', {});
  const miscDataBuffer = generateMiscDataBlockBuffer({});
  const metaDataBuf = Buffer.from(JSON.stringify({ contents: [1, 2, 4], version: window.FLUX?.version }));
  const headerBuffer = Buffer.concat([
    valueToVIntBuffer(metaDataBuf.length),
    metaDataBuf,
    valueToVIntBuffer(svgBlockBuf.length),
    valueToVIntBuffer(imageSourceBlockBuffer.length),
    valueToVIntBuffer(0),
    valueToVIntBuffer(miscDataBuffer.length),
  ]);

  return Buffer.concat([
    signatureBuffer,
    valueToVIntBuffer(headerBuffer.length),
    headerBuffer,
    svgBlockBuf,
    imageSourceBlockBuffer,
    miscDataBuffer,
    Buffer.from([0x00]),
  ]);
};

const utf8 = new TextDecoder('utf-8', { fatal: true });

// Every reader receives only its own block. Buffer.subarray silently clamps an overrun,
// so check lengths before taking a view, including each nested binary record.
const readPayload = (buf: Buffer, offset: number) => {
  const length = readVInt(buf, offset);

  if (length.value > buf.length - length.offset) throw new Error('Truncated BEAM payload');

  const end = length.offset + length.value;

  return { end, payload: buf.subarray(length.offset, end) };
};

type BinarySources = Map<string, Buffer>;

const readSources = (block?: Buffer): BinarySources => {
  const sources: BinarySources = new Map();

  if (!block) return sources;

  let offset = 0;

  while (offset < block.length) {
    const size = block.readUInt8(offset++);

    if (!size || size > block.length - offset) throw new Error('Invalid BEAM source ID length');

    const id = utf8.decode(block.subarray(offset, offset + size));
    const { end, payload } = readPayload(block, offset + size);

    if (!id || sources.has(id) || !payload.length) throw new Error('Invalid BEAM source');

    sources.set(id, payload);
    offset = end;
  }

  return sources;
};

const readBlocks = (buf: Buffer) => {
  if (buf.toString('utf8', 0, 4) !== 'Beam' || buf[4] !== 2) throw new Error('Unsupported BEAM format');

  const { end, payload: header } = readPayload(buf, 5);
  // Early releases used free-form metadata. Even some JSON headers list a thumbnail
  // when none was saved. The size table, not metadata.contents, describes the blocks.
  let cursor = readPayload(header, 0).end;
  const blocks = new Map<number, Buffer>();
  let offset = end;
  let type = 1;

  while (cursor < header.length) {
    const length = readVInt(header, cursor);

    cursor = length.offset;

    if (length.value) {
      if (![1, 2, 3, 4, 6, 7, 8].includes(type) || buf[offset] !== type) {
        throw new Error('Missing or unsupported BEAM block');
      }

      const block = readPayload(buf, offset + 1);

      if (block.end - offset !== length.value) throw new Error('Invalid BEAM block size');

      blocks.set(type, block.payload);
      offset = block.end;
    }

    type++;
  }

  const svg = blocks.get(1);

  if (!svg?.length || buf[offset] !== 0 || offset !== buf.length - 1) throw new Error('Invalid BEAM block sequence');

  const misc = blocks.get(4);
  const data = misc ? JSON.parse(utf8.decode(misc)) : {};

  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid BEAM settings');

  // Check the structures consumed immediately by the controllers. Older versions
  // may omit newer fields (e.g. the CSV file name or the print-and-cut mark type).
  const { ce, pnc, rotarySources, vt } = data as MiscData;

  if (
    ce != null &&
    (!ce.bbox ||
      !Array.isArray(ce.points) ||
      !ce.points.every((row) => Array.isArray(row) && row.every((point) => Array.isArray(point) && point.length >= 3)))
  ) {
    throw new Error('Invalid BEAM curve engraving data');
  }

  if (vt != null && (!Array.isArray(vt.csvContent) || !vt.csvContent.every(Array.isArray))) {
    throw new Error('Invalid BEAM variable text');
  }

  if (pnc != null && (!pnc.fullBBox || !Array.isArray(pnc.markPositions))) {
    throw new Error('Invalid BEAM print and cut settings');
  }

  const text = utf8.decode(svg);

  return {
    data: { ce, pnc, rotarySources, vt },
    depths: readSources(blocks.get(8)),
    images: readSources(blocks.get(2)),
    meshes: readSources(blocks.get(6)),
    points: readSources(blocks.get(7)),
    project: parseProjectSvg(text),
    text,
  };
};

// Decode into the detached SVG, one image at a time to bound peak canvas memory.
// The original source URL is restored after SVG sanitization for further editing.
const prepareImages = async (
  project: Document,
  sources: BinarySources,
  urls: Map<SVGImageElement, string>,
  sourceUrl = (bytes: Buffer) => URL.createObjectURL(new Blob([new Uint8Array(bytes)])),
) => {
  for (const [id, bytes] of sources) {
    const image = project.getElementById(id) as Element | null;

    if (image?.localName !== 'image') throw new Error('Missing BEAM image');

    const url = sourceUrl(bytes);

    urls.set(image as SVGImageElement, url);
    image.setAttribute('origImage', url);
    image.setAttribute('preserveAspectRatio', 'none');
    await updateImageDisplay(image as SVGImageElement, { rejectOnError: true, useNativeSize: true });
  }
};

// Sanitization drops origImage. A workarea change can then convert a printing layer to grayscale,
// including creating a second symbol shared by all placements that need the other display mode.
// Restore only URLs from the verified binary block and repaint each changed display once.
const restoreImages = async (urls: Map<SVGImageElement, string>, warps: Map<SVGImageElement, string>) => {
  for (const [image, url] of urls) {
    for (const target of [image, getBitmapVariantImage(image)]) {
      if (!target) continue;

      if (target.ownerDocument !== document || !target.isConnected) {
        throw new Error('BEAM image removed during SVG import');
      }

      target.setAttribute('origImage', url);

      const warp = warps.get(image);

      if (warp) target.setAttribute('data-trapezoid', warp);

      const fullColor = (target.closest('g.layer') ?? target).getAttribute('data-fullcolor') === '1';

      if (fullColor !== (target.getAttribute('display-fullcolor') === '1')) {
        await updateImageDisplay(target, { rejectOnError: true, useNativeSize: true });
      }
    }
  }
};

/**
 * Rebuild the STL objects of block 6.
 *
 * The mesh binary alone is not an object: the placement lives on the projection rect that block 1
 * has already restored, so an id with no rect is a leftover and is skipped. `data-stl-transform`
 * rather than `data-stl-matrix` is the source here — the matrix cannot be decomposed back into
 * position / rotation / scale / flip once a mirror is involved.
 */
const readStlSource = (sources: BinarySources, loaded: StlObject[]) => {
  for (const [id, bytes] of sources) {
    const elem = document.getElementById(id);

    if (!elem || !isStlProjection(elem)) {
      console.warn(`STL mesh ${id} has no projection rect, skipped`);
      continue;
    }

    // a standalone copy: `subarray` is a view over the whole file, and this buffer outlives the read
    // — it is what gets written back out and sent to swiftray. Copy only after the projection has
    // accepted the binary; a document downgraded to 2D must not materialize its STL payload.
    const meshBuffer = new Uint8Array(bytes).buffer;

    const transforms = parseStlTransform(elem);

    if (!transforms) throw new Error(`STL object ${id} has no usable ${STL_ATTR.transform}`);

    const geometry = new STLLoader().parse(meshBuffer);

    loaded.push({
      buffer: meshBuffer,
      geometry,
      id,
      initialTransform: transforms.initialTransform,
      transform: transforms.transform,
    });
  }
};

/**
 * Rebuild point clouds from block 7 after their SVG projection is restored: photo point clouds, and
 * standalone ones (a data-stl rect of kind point-cloud), which only files from uv-dev builds have.
 */
const readPointCloudSource = (sources: BinarySources, loaded: StlObject[]) => {
  for (const [id, bytes] of sources) {
    const elem = document.getElementById(id);
    const isPhotoPointCloud = elem?.hasAttribute(PHOTO_3D_ATTR.marker);
    const isStandalonePointCloud =
      elem?.hasAttribute(STL_ATTR.marker) && elem.getAttribute(STL_ATTR.kind) === 'point-cloud';

    if (!elem?.hasAttribute(POINT_CLOUD_ATTR.marker) || (!isPhotoPointCloud && !isStandalonePointCloud)) {
      console.warn(`Point cloud ${id} has no marked projection, skipped`);
      continue;
    }

    const pointCloudBuffer = new Uint8Array(bytes).buffer;
    const transforms = parseStlTransform(elem);

    if (!transforms) throw new Error(`Point cloud ${id} has no usable ${STL_ATTR.transform}`);

    const { version } = decodePointCloud(pointCloudBuffer);

    if (elem.getAttribute(POINT_CLOUD_ATTR.marker) !== String(version)) {
      throw new Error(`Point cloud ${id} marker does not match binary version ${version}`);
    }

    loaded.push({
      geometry: createPointCloudGeometry(pointCloudBuffer),
      id,
      initialTransform: transforms.initialTransform,
      kind: 'point-cloud',
      pointCloudBuffer,
      transform: transforms.transform,
    });
  }
};

/**
 * Attach block 8's depth to the photo point clouds block 7 already rebuilt; a depth whose point cloud
 * is missing is a leftover and is skipped.
 */
const readDepthSource = (sources: BinarySources, pointClouds: StlObject[]) => {
  for (const [id, bytes] of sources) {
    const object = pointClouds.find((candidate) => candidate.id === id);

    if (!object || !document.getElementById(id)?.hasAttribute(PHOTO_TO_3D_ATTR.marker)) {
      console.warn(`Depth ${id} has no photo-to-3D point cloud, skipped`);
      continue;
    }

    const depth = new Uint8Array(bytes).buffer;

    decodeDepthSource(depth);
    object.depthSource = depth;
  }
};

const readFileBytes = async (file: File): Promise<Buffer> => {
  const data = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();

    reader.onloadend = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(reader.error ?? new Error('Could not read BEAM file'));
    };
    reader.readAsArrayBuffer(file);
  });

  return Buffer.from(data);
};

/**
 * Decode artwork without installing a project or publishing history. A batch may be cancelled
 * before any item is mounted, so each original is self-contained instead of owning a blob URL.
 * Only these verified sources may be put back after the editor sanitizes the detached document.
 */
export const readBeamArtwork = async (file: File) => {
  const { depths, images, meshes, points, project } = readBlocks(await readFileBytes(file));
  const root = project.documentElement;

  if (
    meshes.size ||
    points.size ||
    depths.size ||
    root.getAttribute('data-inner-engraving') === 'true' ||
    root.querySelector(`[${STL_ATTR.marker}], [${PHOTO_3D_ATTR.marker}]`)
  ) {
    throw new Error('A 3D project cannot be imported as 2D artwork');
  }

  const originals = new Map<SVGImageElement, string>();

  await prepareImages(
    project,
    images,
    originals,
    (bytes) => `data:application/octet-stream;base64,${bytes.toString('base64')}`,
  );

  return { originals, project };
};

/** Apply a prepared scene as one history step, rolling back the unpublished batch on failure. */
const applyBeam = async (
  { data, depths, meshes, points, project, text }: ReturnType<typeof readBlocks>,
  urls: Map<SVGImageElement, string>,
  canApply: () => boolean,
  warps: Map<SVGImageElement, string>,
): Promise<boolean> => {
  const command = new history.BatchCommand('Load Beam File');
  let resumeCapture: (() => void) | undefined;
  let revealCanvas: (() => void) | undefined;
  const beforeInstall = () => {
    // The workarea prompt can outlive the cloud account that requested this scene.
    if (!canApply()) throw new Error('Project open cancelled before installation');

    resumeCapture = pauseCapture();

    // The incoming SVG is temporarily at unit scale while its previews are measured.
    // Keep layout available for getBBox and leave the document's own styles untouched.
    const root = document.getElementById('svgroot');

    if (root) {
      const { opacity } = root.style;

      root.style.opacity = '0';
      revealCanvas = () => {
        root.style.opacity = opacity;
      };
    }
  };
  const previousStl = useStlStore.getState();
  const previousText = useVariableTextState.getState();
  const previousResume = useResumeConfigStore.getState();
  const objects: StlObject[] = [];
  let applied = false;

  try {
    applied = await importBvgString(text, { beforeInstall, parentCmd: command, project });

    if (!applied) return false;

    await restoreImages(urls, warps);

    // The SVG swap is still reversible until the history command is published below.
    if (!canApply()) throw new Error('Project open cancelled during installation');

    readStlSource(meshes, objects);
    readPointCloudSource(points, objects);
    readDepthSource(depths, objects);
    objects.push(...readPhotoPlaneObjects());

    curveEngravingModeController.loadData(data.ce ?? null, { parentCmd: command });

    if (data.vt) useVariableTextState.setState(data.vt);

    useResumeConfigStore.setState({ config: data.pnc ?? null });

    const postReadBeam = (): void => {
      workareaManager.setWorkarea(useDocumentStore.getState().workarea);
      workareaManager.resetView();
      syncStlObjectsWithDom(objects);
    };

    // Keep the old geometry alive until all of the new document has been installed.
    useStlStore.setState({ objects: {}, selectedIds: [] });
    postReadBeam();
    command.onAfter = postReadBeam;
    undoManager.addCommandToHistory(command);
    Object.values(previousStl.objects).forEach(({ geometry }) => geometry.dispose());

    return true;
  } catch (error) {
    if (applied) {
      command.onAfter = undefined;
      try {
        command.unapply();
      } finally {
        useStlStore.setState(previousStl);
        useVariableTextState.setState(previousText);
        useResumeConfigStore.setState(previousResume);
        objects.forEach(({ geometry }) => geometry.dispose());
      }
    }

    throw error;
  } finally {
    revealCanvas?.();
    resumeCapture?.();
  }
};

/** Validate the entire file and decode its image sources before replacing any editor state. */
const readBeam = async (file: File, canApply: () => boolean = () => true): Promise<boolean> => {
  const revision = currentFileManager.getRevision();
  const urls = new Map<SVGImageElement, string>();
  const warpUrls: string[] = [];
  let loaded = false;

  try {
    const blocks = readBlocks(await readFileBytes(file));

    await prepareImages(blocks.project, blocks.images, urls);

    if (currentFileManager.getRevision() !== revision || !canApply()) return false;

    const warps = restoreRotarySources(urls, blocks.data.rotarySources, warpUrls);

    loaded = await applyBeam(blocks, urls, canApply, warps);
  } catch (error) {
    console.error('Failed to read the project', error);
  } finally {
    if (!loaded) {
      urls.forEach((url) => URL.revokeObjectURL(url));
      warpUrls.forEach((url) => URL.revokeObjectURL(url));
    }
  }

  if (loaded) Progress.popById('loading_image');

  return loaded;
};

const readBeamFileInfo = async (
  file: File,
): Promise<{ innerEngraving: boolean; thumbnail: string; workarea: null | string }> => {
  const buf = await readFileBytes(file);

  // Find data-workarea in the beginning of the file
  const content = buf.subarray(0, 1000).toString('utf-8');
  const workareaString = content.match(/data-workarea="([^"]+)"/);
  const workarea = workareaString ? workareaString[1] : null;
  // from the header's metadata, so the mode is known without parsing a single block — the same role
  // workarea plays in the 'ask-change-workarea' flow when opening a file
  const innerEngraving = /"innerEngraving":true/.test(content);
  let blockType = 0;
  let { offset, value: size } = readVInt(buf, 5); // skip signature and metadata

  // Find thumbnail block
  while (offset < buf.length && blockType !== 3) {
    offset += size;
    blockType = buf.readUInt8(offset);

    if (blockType === 0) break;

    ({ offset, value: size } = readVInt(buf, offset + 1));
  }

  return {
    innerEngraving,
    thumbnail: blockType === 3 ? `data:image/png;base64,${buf.subarray(offset, offset + size).toString('base64')}` : '',
    workarea,
  };
};

/**
 * The picture of a multi-canvas BVG is its first canvas (the layers without a canvas tag), as the
 * BEAM cover is; a single-canvas file is returned as it is.
 */
const isolateFirstCanvas = (content: string): string => {
  if (!content.includes(`${CANVAS_ID_ATTR}=`)) return content;

  try {
    const doc = new DOMParser().parseFromString(content, 'image/svg+xml');

    doc.documentElement
      .querySelectorAll(`:scope > g[${CANVAS_ID_ATTR}], :scope > metadata.${CANVAS_METADATA_CLASS}`)
      .forEach((element) => element.remove());

    return new XMLSerializer().serializeToString(doc);
  } catch (error) {
    console.warn('Failed to isolate the first canvas of a bvg preview', error);

    return content;
  }
};

/**
 * Note: bvg has no thumbnail block, so the whole file is handed to an `<img>` as a data uri. That
 * render is an isolated document, so two things do not come through: text falls back to another
 * face, since the app's webfonts are not inlined; and in files saved before the export flow started
 * switching `use` back to the original symbols, elements pointing at an `_image` preview symbol are
 * missing, since those reference blob urls from the editing session that has long since ended.
 */
const readBvgFileInfo = async (file: File): Promise<{ thumbnail: string; workarea: null | string }> => {
  const data = await new Promise<ArrayBuffer>((resolve) => {
    const fr = new FileReader();

    fr.onloadend = (evt) => {
      resolve(evt.target!.result as ArrayBuffer);
    };
    fr.readAsArrayBuffer(file);
  });
  const buf = Buffer.from(data);

  // Find data-workarea in the beginning of the file
  const content = buf.toString('utf-8');
  const workareaString = content.match(/data-workarea="([^"]+)"/);
  const workarea = workareaString ? workareaString[1] : null;

  return {
    thumbnail: `data:image/svg+xml; charset=utf8, ${encodeURIComponent(isolateFirstCanvas(content))}`,
    workarea,
  };
};

export default {
  captureProjectExtras,
  generateBeamBuffer,
  generateSvgOnlyBeamBuffer,
  readBeam,
  readBeamFileInfo,
  readBvgFileInfo,
};
