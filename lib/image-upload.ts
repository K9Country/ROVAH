import * as ImageManipulator from 'expo-image-manipulator';

type ImageAsset = {
  file?: {
    arrayBuffer: () => Promise<ArrayBuffer>;
    size: number;
    type: string;
  };
  uri: string;
  width?: number;
  height?: number;
};

type ImageUploadOptions = {
  maxDimension: number;
  compress: number;
  useSourceFileOnWeb?: boolean;
};

/**
 * Converts user-selected images to a sensibly sized JPEG before uploading.
 * Keeping the original aspect ratio avoids unexpected crops while removing
 * camera-sized source files from Storage.
 */
export async function prepareImageUpload(
  asset: ImageAsset,
  { maxDimension, compress, useSourceFileOnWeb = false }: ImageUploadOptions
) {
  if (useSourceFileOnWeb && asset.file) {
    const mimeType = asset.file.type.toLowerCase();
    const typeMap = {
      'image/jpeg': { contentType: 'image/jpeg' as const, extension: 'jpg' as const },
      'image/png': { contentType: 'image/png' as const, extension: 'png' as const },
      'image/webp': { contentType: 'image/webp' as const, extension: 'webp' as const },
    };
    const fileType = typeMap[mimeType as keyof typeof typeMap];
    if (!fileType) throw new Error('Choose a JPEG, PNG, or WebP photo.');
    if (asset.file.size > 5 * 1024 * 1024) throw new Error('Choose a photo smaller than 5 MB.');

    return {
      arrayBuffer: await asset.file.arrayBuffer(),
      ...fileType,
    };
  }

  const context = ImageManipulator.ImageManipulator.manipulate(asset.uri);
  const largestDimension = Math.max(asset.width ?? 0, asset.height ?? 0);

  if (largestDimension > maxDimension && asset.width && asset.height) {
    context.resize(
      asset.width >= asset.height
        ? { width: maxDimension, height: null }
        : { width: null, height: maxDimension }
    );
  }

  const renderedImage = await context.renderAsync();
  const optimizedImage = await renderedImage.saveAsync({
    compress,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  const response = await fetch(optimizedImage.uri);
  if (!response.ok) throw new Error('We could not prepare that photo for upload.');

  return {
    arrayBuffer: await response.arrayBuffer(),
    contentType: 'image/jpeg' as const,
    extension: 'jpg' as const,
  };
}
