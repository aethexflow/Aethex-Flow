export interface ToolItem {
  id: string;
  name: string;
  category: 'images' | 'documents' | 'text' | 'developer' | 'utilities';
  categoryLabel: string;
  description: string;
  iconName: string;
  isPinned: boolean;
  isInstalled: boolean;
  status: 'Ready' | 'Processing' | 'Idle';
  permissions: string[];
  actionKeywords: string[];
}

export const INITIAL_TOOLS: ToolItem[] = [
  {
    id: 'dubbing-studio',
    name: 'Live Dubbing Player',
    category: 'utilities',
    categoryLabel: 'Live Dubbing Player',
    description: 'Open a YouTube-style video player to load video on your device, inspect metadata & audio, and play with live synced dubbing.',
    iconName: 'Film',
    isPinned: true,
    isInstalled: true,
    status: 'Ready',
    permissions: ['Local device video load', 'Metadata & audio info', 'Real-time voice sync'],
    actionKeywords: [
      'live dubbing player',
      'dubbing player',
      'video player',
      'youtube player',
      'live dub',
      'voiceover',
      'speaker separation',
      'dubbing',
    ],
  },
  {
    id: 'video-studio',
    name: 'Automated Video Editor',
    category: 'utilities',
    categoryLabel: 'Video Editor',
    description: 'Edit videos, trim clips, and export directly on the timeline.',
    iconName: 'Film',
    isPinned: true,
    isInstalled: true,
    status: 'Ready',
    permissions: ['Timeline editor', 'Video export'],
    actionKeywords: ['video', 'editor', 'shorts', 'reels', 'clip', 'trim'],
  },
  {
    id: 'background-remover',
    name: 'Background Remover',
    category: 'images',
    categoryLabel: 'Images',
    description: 'Remove image backgrounds locally with one drop.',
    iconName: 'Image',
    isPinned: false,
    isInstalled: true,
    status: 'Ready',
    permissions: ['Local file access', 'Canvas pixel manipulation'],
    actionKeywords: ['background', 'remove bg', 'transparent', 'cutout', 'png'],
  },
  {
    id: 'image-converter',
    name: 'Image Converter',
    category: 'images',
    categoryLabel: 'Images',
    description: 'Convert PNG, JPG, and WebP formats with scaling.',
    iconName: 'RefreshCw',
    isPinned: false,
    isInstalled: true,
    status: 'Ready',
    permissions: ['Format encoding', 'Local export'],
    actionKeywords: ['convert', 'webp', 'jpg', 'png', 'transform image'],
  },
];

export function routeNaturalCommandToTool(query: string, tools: ToolItem[]): ToolItem | null {
  const clean = query.toLowerCase().trim();
  if (!clean) return null;

  let bestTool: ToolItem | null = null;
  let bestScore = 0;

  for (const tool of tools) {
    let score = 0;
    const toolNameLower = tool.name.toLowerCase();

    if (toolNameLower === clean) {
      return tool;
    }
    if (toolNameLower.includes(clean) || clean.includes(toolNameLower)) {
      score += 20;
    }

    for (const kw of tool.actionKeywords) {
      const kwLower = kw.toLowerCase();
      if (clean.includes(kwLower)) {
        score += kwLower.length + 3;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestTool = tool;
    }
  }

  if (bestTool && bestScore > 0) {
    return bestTool;
  }

  if (clean.includes('video') || clean.includes('clip') || clean.includes('timeline') || clean.includes('reel') || clean.includes('short')) {
    return tools.find((t) => t.id === 'video-studio') || null;
  }
  if (clean.includes('cutout') || clean.includes('erase background') || clean.includes('photo')) {
    return tools.find((t) => t.id === 'background-remover') || null;
  }
  if (clean.includes('convert') || clean.includes('webp') || clean.includes('jpg')) {
    return tools.find((t) => t.id === 'image-converter') || null;
  }

  return tools.find((t) => t.id === 'dubbing-studio') || null;
}