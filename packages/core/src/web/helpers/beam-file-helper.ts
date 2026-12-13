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
import type { StlObject } from '@core/app/stores/stlStore';
import { useVariableTextState, type VariableTextState } from '@core/app/stores/variableText';
import { CANVAS_ID_ATTR, CANVAS_METADATA_CLASS } from '@core/app/svgedit/canvases/constants';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { importBvgString } from '@core/app/svgedit/operations/import/importBvg';
import { PHOTO_3D_ATTR, PHOTO_TO_3D_ATTR, POINT_CLOUD_ATTR, STL_ATTR } from '@core/app/svgedit/stl/constants';
import { isStlProjection } from '@core/app/svgedit/stl/getters';
import { readPhotoPlaneObjects } from '@core/app/svgedit/stl/photoPlane';
import { createPointCloudGeometry, decodePointCloud } from '@core/app/svgedit/stl/pointCloud';
import { syncStlObjectsWithDom } from '@core/app/svgedit/stl/sync';
import { parseStlTransform } from '@core/app/svgedit/stl/transformAttr';
import workareaManager from '@core/app/svgedit/workarea';
import { pauseCapture } from '@core/helpers/browserCopies/signals';
import updateImageDisplay from '@core/helpers/image/updateImageDisplay';
import { hasVariableText } from '@core/helpers/variableText';
import type { CurveEngraving } from '@core/interfaces/ICurveEngraving';
import type { IBatchCommand } from '@core/interfaces/IHistory';

interface MiscData {
  ce?: CurveEngraving;
  pnc?: ResumeConfig;
  vt?: VariableTextState;
}

// Create VInt Buffer, first bit indicate continue or not, other 7 bits represent value
const valueToVIntBuffer = (value) => {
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

const readVInt = (buffer, offset = 0) => {
  let v = 0;
  let currentByte = 0;
  let currentOffset = offset;

  while (true) {
    const b = buffer.readUInt8(currentOffset);

    currentOffset += 1;
    v += (b % 128) * 2 ** (7 * currentByte);
    currentByte += 1;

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
  let tempbuffer = Buffer.alloc(0);
  const ids = Object.keys(sources);

  for (let i = 0; i < ids.length; i += 1) {
    const id = ids[i];
    const idSizeBuf = Buffer.alloc(1);
    const idBuf = Buffer.from(id);

    idSizeBuf.writeUInt8(idBuf.length, 0);

    const dataBuf = Buffer.from(sources[id]);
    const dataSizeBuf = valueToVIntBuffer(dataBuf.length);

    tempbuffer = Buffer.concat([tempbuffer, idSizeBuf, idBuf, dataSizeBuf, dataBuf]);
  }

  return Buffer.concat([localHeaderTypeBuffer(type), valueToVIntBuffer(tempbuffer.length), tempbuffer]);
};

const generateThumbnailBlockBuffer = (thumbnail: ArrayBuffer): Buffer => {
  let blocBuffer = localHeaderTypeBuffer('thumbnail');
  const imageBuffer = Buffer.from(thumbnail);

  blocBuffer = Buffer.concat([blocBuffer, valueToVIntBuffer(imageBuffer.length), imageBuffer]);

  return blocBuffer;
};

const generateMiscDataBlockBuffer = (data: MiscData): Buffer => {
  const headerBuf = localHeaderTypeBuffer('miscData');
  const contentBuf = Buffer.from(JSON.stringify(data));
  const lengthVintBuf = valueToVIntBuffer(contentBuf.length);

  return Buffer.concat([headerBuf, lengthVintBuf, contentBuf]);
};

const generateBeamBuffer = (
  svgString: string,
  imageSources: { [id: string]: ArrayBuffer },
  thumbnail?: ArrayBuffer,
  stlSources: { [id: string]: ArrayBuffer } = {},
  pointCloudSources: { [id: string]: ArrayBuffer } = {},
  depthSources: { [id: string]: ArrayBuffer } = {},
): Buffer => {
  const signatureBuffer = Buffer.from([66, 101, 97, 109, 2]); // Bvg{version in uint} max to 255
  const svgBlockBuf = generateSvgBlockBuffer(svgString);
  const imageSourceBlockBuffer = generateBinarySourceBlockBuffer('imageSource', imageSources);
  const hasStl = Object.keys(stlSources).length > 0;
  const hasPointCloud = Object.keys(pointCloudSources).length > 0;
  const hasPhotoPlane = Boolean(document.querySelector(`#svgcontent [${PHOTO_3D_ATTR.marker}]`));
  // Extension block 6 follows every standard block; newer extension blocks are appended after it.
  const stlSourceBlockBuffer = hasStl ? generateBinarySourceBlockBuffer('stlSource', stlSources) : null;
  const pointCloudSourceBlockBuffer = hasPointCloud
    ? generateBinarySourceBlockBuffer('pointCloudSource', pointCloudSources)
    : null;
  const depthSourceBlockBuffer =
    Object.keys(depthSources).length > 0 ? generateBinarySourceBlockBuffer('depthSource', depthSources) : null;
  const thumbnailBlockBuffer = thumbnail ? generateThumbnailBlockBuffer(thumbnail) : null;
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

  const miscDataBuffer = generateMiscDataBlockBuffer(miscData);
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

const readHeader = (headerBuf: Buffer) => {
  let vInt;
  let offset = 0;

  vInt = readVInt(headerBuf, offset);
  offset = vInt.offset;

  const metadataSize = vInt.value;
  // Can be used to load specific data without read all blocks
  const metaData = headerBuf.toString('utf-8', offset, offset + metadataSize);

  console.log(metaData);
  offset += metadataSize;
  vInt = readVInt(headerBuf, offset);
  offset = vInt.offset;
  // console.log('svgBlockSize', vInt.value);
  vInt = readVInt(headerBuf, offset);
  offset = vInt.offset;

  // console.log('Image Source block Size', vInt.value);
  if (offset < headerBuf.length) {
    vInt = readVInt(headerBuf, offset);
    offset = vInt.offset;
    // console.log('Thumbnail block Size', vInt.value);
  }
};

const readImageSource = (buf: Buffer, offset: number, end: number) => {
  let currentOffset = offset;

  while (currentOffset < end) {
    const idSize = buf.readUInt8(currentOffset);

    currentOffset += 1;

    const id = buf.toString('utf-8', currentOffset, currentOffset + idSize);

    currentOffset += idSize;

    const { offset: newOffset, value: imageSize } = readVInt(buf, currentOffset);

    currentOffset = newOffset;

    const blob = new Blob([buf.subarray(currentOffset, currentOffset + imageSize)]);
    const src = URL.createObjectURL(blob);

    currentOffset += imageSize;

    const image = document.querySelector(`image#${id}`);

    if (image) {
      image.setAttribute('origImage', src);
      image.setAttribute('preserveAspectRatio', 'none');
      updateImageDisplay(image as SVGImageElement, { useNativeSize: true });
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
const readStlSource = (buf: Buffer, offset: number, end: number, loaded: StlObject[]) => {
  let currentOffset = offset;

  while (currentOffset < end) {
    const idSize = buf.readUInt8(currentOffset);

    currentOffset += 1;

    const id = buf.toString('utf-8', currentOffset, currentOffset + idSize);

    currentOffset += idSize;

    const { offset: newOffset, value: meshSize } = readVInt(buf, currentOffset);

    currentOffset = newOffset;

    const meshOffset = currentOffset;

    currentOffset += meshSize;

    const elem = document.getElementById(id);

    if (!elem || !isStlProjection(elem)) {
      console.warn(`STL mesh ${id} has no projection rect, skipped`);
      continue;
    }

    // a standalone copy: `subarray` is a view over the whole file, and this buffer outlives the read
    // — it is what gets written back out and sent to swiftray. Copy only after the projection has
    // accepted the binary; a document downgraded to 2D must not materialize its STL payload.
    const meshBuffer = new Uint8Array(buf.subarray(meshOffset, meshOffset + meshSize)).buffer;

    const transforms = parseStlTransform(elem);

    if (!transforms) {
      console.error(`STL object ${id} has no usable ${STL_ATTR.transform}, skipped`);
      continue;
    }

    try {
      const geometry = new STLLoader().parse(meshBuffer);

      loaded.push({
        buffer: meshBuffer,
        geometry,
        id,
        initialTransform: transforms.initialTransform,
        transform: transforms.transform,
      });
    } catch (error) {
      console.error(`Failed to parse STL mesh ${id}`, error);
    }
  }
};

/**
 * Rebuild point clouds from block 7 after their SVG projection is restored: photo point clouds, and
 * standalone ones (a data-stl rect of kind point-cloud), which only files from uv-dev builds have.
 */
const readPointCloudSource = (buf: Buffer, offset: number, end: number, loaded: StlObject[]) => {
  let currentOffset = offset;

  while (currentOffset < end) {
    const idSize = buf.readUInt8(currentOffset);

    currentOffset += 1;

    const id = buf.toString('utf-8', currentOffset, currentOffset + idSize);

    currentOffset += idSize;

    const { offset: newOffset, value: pointCloudSize } = readVInt(buf, currentOffset);

    currentOffset = newOffset;

    const pointCloudOffset = currentOffset;

    currentOffset += pointCloudSize;

    const elem = document.getElementById(id);
    const isPhotoPointCloud = elem?.hasAttribute(PHOTO_3D_ATTR.marker);
    const isStandalonePointCloud =
      elem?.hasAttribute(STL_ATTR.marker) && elem.getAttribute(STL_ATTR.kind) === 'point-cloud';

    if (!elem?.hasAttribute(POINT_CLOUD_ATTR.marker) || (!isPhotoPointCloud && !isStandalonePointCloud)) {
      console.warn(`Point cloud ${id} has no marked projection, skipped`);
      continue;
    }

    const pointCloudBuffer = new Uint8Array(buf.subarray(pointCloudOffset, pointCloudOffset + pointCloudSize)).buffer;

    const transforms = parseStlTransform(elem);

    if (!transforms) {
      console.error(`Point cloud ${id} has no usable ${STL_ATTR.transform}, skipped`);
      continue;
    }

    try {
      const { version } = decodePointCloud(pointCloudBuffer);

      if (elem.getAttribute(POINT_CLOUD_ATTR.marker) !== String(version)) {
        console.error(`Point cloud ${id} marker does not match binary version ${version}, skipped`);
        continue;
      }

      loaded.push({
        geometry: createPointCloudGeometry(pointCloudBuffer),
        id,
        initialTransform: transforms.initialTransform,
        kind: 'point-cloud',
        pointCloudBuffer,
        transform: transforms.transform,
      });
    } catch (error) {
      console.error(`Failed to parse point cloud ${id}`, error);
    }
  }
};

/**
 * Attach block 8's depth to the photo point clouds block 7 already rebuilt; a depth whose point cloud
 * is missing is a leftover and is skipped.
 */
const readDepthSource = (buf: Buffer, offset: number, end: number, pointClouds: StlObject[]) => {
  let currentOffset = offset;

  while (currentOffset < end) {
    const idSize = buf.readUInt8(currentOffset);

    currentOffset += 1;

    const id = buf.toString('utf-8', currentOffset, currentOffset + idSize);

    currentOffset += idSize;

    const { offset: newOffset, value: size } = readVInt(buf, currentOffset);
    const start = newOffset;

    currentOffset = newOffset + size;

    const object = pointClouds.find((candidate) => candidate.id === id);

    if (!object || !document.getElementById(id)?.hasAttribute(PHOTO_TO_3D_ATTR.marker)) {
      console.warn(`Depth ${id} has no photo-to-3D point cloud, skipped`);
      continue;
    }

    object.depthSource = new Uint8Array(buf.subarray(start, start + size)).buffer;
  }
};

const readBlocks = async (
  buf: Buffer,
  offset: number,
  command?: IBatchCommand,
  stlObjects: StlObject[] = [],
  pointCloudObjects: StlObject[] = [],
  // filled in by the SVG content block: whether the scene reached the canvas
  result: { isSvgApplied: boolean } = { isSvgApplied: false },
) => {
  if (offset >= buf.length) {
    console.warn('offset exceed buffer length');

    return -1;
  }

  let currentOffset = offset;
  const blockType = buf.readUInt8(currentOffset);

  currentOffset += 1;

  if (blockType === 0) {
    // Ending Block
    currentOffset = -1;
  } else if (blockType === 1) {
    // Svg Content
    console.log('Svg Content Block');

    const { offset: newOffset, value } = readVInt(buf, currentOffset);

    currentOffset = newOffset;
    console.log('Size', value);

    const svgString = buf.toString('utf-8', currentOffset, currentOffset + value);

    result.isSvgApplied = await importBvgString(svgString, { parentCmd: command });

    if (!result.isSvgApplied) return -1;

    currentOffset += value;
  } else if (blockType === 2) {
    // image source
    console.log('Image Source Block');

    const { offset: newOffset, value } = readVInt(buf, currentOffset);

    currentOffset = newOffset;
    console.log('Size', value);
    readImageSource(buf, currentOffset, currentOffset + value);
    currentOffset += value;
  } else if (blockType === 3) {
    // thumbnail
    console.log('Thumbnail Block');

    const { offset: newOffset, value } = readVInt(buf, currentOffset);

    console.log('Size', value);
    currentOffset = newOffset + value;
  } else if (blockType === 4) {
    // misc data
    console.log('Miscellaneous data');

    const { offset: newOffset, value } = readVInt(buf, currentOffset);

    console.log('Size', value);

    const miscData = buf.toString('utf-8', newOffset, newOffset + value);

    try {
      const data: MiscData = JSON.parse(miscData) as any;

      if (data.ce) {
        console.log(data.ce);
      }

      curveEngravingModeController.loadData(data.ce ?? null, { parentCmd: command });

      if (data.vt) {
        useVariableTextState.setState(data.vt);
      }

      useResumeConfigStore.setState({ config: data.pnc ?? null });
    } catch (e) {
      console.error('Failed to parse misc data', e);
    }
    currentOffset = newOffset + value;
  } else if (blockType === 6) {
    // STL meshes for inner engraving
    console.log('STL Source Block');

    const { offset: newOffset, value } = readVInt(buf, currentOffset);

    currentOffset = newOffset;
    console.log('Size', value);
    readStlSource(buf, currentOffset, currentOffset + value, stlObjects);
    currentOffset += value;
  } else if (blockType === 7) {
    console.log('Point Cloud Source Block');

    const { offset: newOffset, value } = readVInt(buf, currentOffset);

    currentOffset = newOffset;
    console.log('Size', value);
    readPointCloudSource(buf, currentOffset, currentOffset + value, pointCloudObjects);
    currentOffset += value;
  } else if (blockType === 8) {
    console.log('Depth Source Block');

    const { offset: newOffset, value } = readVInt(buf, currentOffset);

    currentOffset = newOffset;
    readDepthSource(buf, currentOffset, currentOffset + value, pointCloudObjects);
    currentOffset += value;
  } else {
    console.error(`Unknown Block Type: ${blockType}`);
    currentOffset = -1;
  }

  return currentOffset;
};

/**
 * Load a .beam into the editor as one undoable step. Resolves true once the whole scene (SVG and
 * every extension block) is applied, false when its SVG content could not be loaded; a malformed
 * file still throws, as before. Web draft checkpoints are paused while it runs.
 */
const readBeam = async (file: File): Promise<boolean> => {
  const resumeCapture = pauseCapture();

  try {
    return await readBeamContent(file);
  } finally {
    resumeCapture();
  }
};

// Walk block boundaries before applying the SVG. A zero inside a thumbnail or mesh is
// not the terminator. Skip length-prefixed extensions without decoding their payloads.
const hasCompleteBlocks = (buf: Buffer): boolean => {
  if (buf.length < 7 || buf.toString('utf8', 0, 4) !== 'Beam') return false;

  try {
    const header = readVInt(buf, 5);
    let offset = header.offset + header.value;
    let hasSvg = false;

    while (offset < buf.length) {
      const type = buf.readUInt8(offset++);

      if (type === 0) return hasSvg && offset === buf.length;

      const length = readVInt(buf, offset);

      if (type === 1 && length.value > 0) hasSvg = true;

      offset = length.offset + length.value;
    }
  } catch {
    // A VINT was cut short.
    return false;
  }

  return false;
};

const readBeamContent = async (file: File): Promise<boolean> => {
  const data = await new Promise<ArrayBuffer>((resolve) => {
    const fr = new FileReader();

    fr.onloadend = (evt) => {
      resolve(evt.target.result as ArrayBuffer);
    };
    fr.readAsArrayBuffer(file);
  });
  const buf = Buffer.from(data);

  if (!hasCompleteBlocks(buf)) return false;

  let offset = 0;
  const signatureBuffer = buf.subarray(offset, 5);

  console.log('Signature:', signatureBuffer.toString());
  offset += 5;

  const version = signatureBuffer.readUInt8(4);

  console.log('Beam Version: ', version);

  const vint = readVInt(buf, offset);
  const headerSize = vint.value;

  offset = vint.offset;

  const headerBuf = buf.subarray(offset, offset + headerSize);

  readHeader(headerBuf);
  offset += headerSize;

  const command = new history.BatchCommand('Load Beam File');
  const stlObjects: StlObject[] = [];
  const pointCloudObjects: StlObject[] = [];
  const result = { isSvgApplied: false };

  while (offset > 0) {
    offset = await readBlocks(buf, offset, command, stlObjects, pointCloudObjects, result);
  }

  if (!result.isSvgApplied) return false;

  const photoObjects = readPhotoPlaneObjects();

  const postReadBeam = (): void => {
    workareaManager.setWorkarea(useDocumentStore.getState().workarea);
    workareaManager.resetView();
    // the meshes live outside the DOM, so undo and redo of the load have to add and remove them
    // alongside the rects, exactly like a single STL import does
    syncStlObjectsWithDom([...stlObjects, ...photoObjects, ...pointCloudObjects]);
  };

  command.onAfter = postReadBeam;
  postReadBeam();

  undoManager.addCommandToHistory(command);
  Progress.popById('loading_image');

  return result.isSvgApplied;
};

const readBeamFileInfo = async (
  file: File,
): Promise<{ innerEngraving: boolean; thumbnail: string; workarea: null | string }> => {
  const data = await new Promise<ArrayBuffer>((resolve) => {
    const fr = new FileReader();

    fr.onloadend = (evt) => {
      resolve(evt.target!.result as ArrayBuffer);
    };
    fr.readAsArrayBuffer(file);
  });
  const buf = Buffer.from(data);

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
  generateBeamBuffer,
  generateSvgOnlyBeamBuffer,
  readBeam,
  readBeamFileInfo,
  readBvgFileInfo,
};
