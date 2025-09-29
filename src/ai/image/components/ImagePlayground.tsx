'use client';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Download,
  History,
  ImageIcon,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { imageHelpers } from '../lib/image-helpers';

type WorkflowType = 'figure' | 'restore';

interface WorkflowOption {
  value: WorkflowType;
  label: string;
  description: string;
  requiresTheme: boolean;
  icon: ReactNode;
}

const WORKFLOW_OPTIONS: WorkflowOption[] = [
  {
    value: 'figure',
    label: '手办生成器',
    description: '为上传的形象生成手办风格效果，可自定义主题。',
    requiresTheme: true,
    icon: <Sparkles className="size-5" />,
  },
  {
    value: 'restore',
    label: '老照片修复',
    description: '自动修复模糊或老旧照片，恢复高清细节。',
    requiresTheme: false,
    icon: <History className="size-5" />,
  },
];

interface N8nResponse {
  image?: string;
  imageUrl?: string;
  summary?: string;
  error?: string;
}

export function ImagePlayground() {
  const [workflow, setWorkflow] = useState<WorkflowType>('figure');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [theme, setTheme] = useState('');
  const [resultImageBase64, setResultImageBase64] = useState<string | null>(
    null
  );
  const [resultImageUrl, setResultImageUrl] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedWorkflow = WORKFLOW_OPTIONS.find(
    (option) => option.value === workflow
  );

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return undefined;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  useEffect(() => {
    if (!selectedWorkflow?.requiresTheme) {
      setTheme('');
    }
  }, [selectedWorkflow]);

  const resetResult = () => {
    setResultImageBase64(null);
    setResultImageUrl(null);
    setSummary(null);
    setError(null);
  };

  const handleWorkflowChange = (value: WorkflowType) => {
    setWorkflow(value);
    resetResult();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    resetResult();
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const droppedFile = event.dataTransfer.files?.[0];
    if (!droppedFile) return;
    setFile(droppedFile);
    resetResult();
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!file) {
      setError('请先上传一张图片');
      return;
    }

    if (selectedWorkflow?.requiresTheme && theme.trim().length === 0) {
      setError('请输入生成主题');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const formData = new FormData();
      formData.append('workflow', workflow);
      formData.append('file', file);
      if (theme.trim().length > 0) {
        formData.append('theme', theme.trim());
      }

      const response = await fetch('/api/n8n/generate', {
        method: 'POST',
        body: formData,
      });

      const data = (await response.json()) as N8nResponse;

      if (!response.ok) {
        throw new Error(data.error ?? '生成失败，请稍后重试');
      }

      setResultImageBase64(data.image ?? null);
      setResultImageUrl(data.imageUrl ?? null);
      setSummary(data.summary ?? null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : '生成失败，请稍后重试';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveFile = () => {
    setFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    resetResult();
    setTheme('');
  };

  const handleDownload = () => {
    if (resultImageBase64) {
      imageHelpers
        .shareOrDownload(resultImageBase64, workflow)
        .catch(() => setError('下载或分享图片失败，请稍后重试'));
      return;
    }

    if (resultImageUrl) {
      window.open(resultImageUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const renderResultImage = () => {
    if (resultImageBase64) {
      return `data:image/png;base64,${resultImageBase64}`;
    }
    if (
      typeof resultImageUrl === 'string' &&
      resultImageUrl.trim().length > 0
    ) {
      return resultImageUrl;
    }
    return undefined;
  };

  const imageSrc = renderResultImage();

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>选择工作流</CardTitle>
              <CardDescription>
                支持手办生成器与老照片修复两个工作流，请先选择需要执行的类型。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                {WORKFLOW_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => handleWorkflowChange(option.value)}
                    className={`flex h-full w-full items-start gap-3 rounded-lg border p-4 text-left transition-colors ${
                      workflow === option.value
                        ? 'border-primary bg-primary/10'
                        : 'hover:border-primary/60'
                    }`}
                  >
                    <div className="mt-1 text-primary">{option.icon}</div>
                    <div>
                      <div className="text-base font-semibold">
                        {option.label}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {option.description}
                      </p>
                      {option.requiresTheme && (
                        <p className="mt-2 text-xs text-primary/80">
                          需要填写主题
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>上传素材</CardTitle>
              <CardDescription>
                支持拖拽或点击上传 PNG、JPG 格式图片，大小不超过 10MB。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-6" onSubmit={handleSubmit}>
                <div className="space-y-3">
                  <Label className="text-sm font-medium">预览</Label>
                  <div
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-muted-foreground/40 bg-muted/40 p-8 text-center transition hover:border-primary hover:bg-primary/5"
                  >
                    {previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previewUrl}
                        alt="上传预览"
                        className="max-h-64 rounded-md object-contain"
                      />
                    ) : (
                      <>
                        <Upload className="size-8 text-muted-foreground" />
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-muted-foreground">
                            点击或拖拽图片上传
                          </p>
                          <p className="text-xs text-muted-foreground">
                            支持 PNG、JPG，最大 10MB
                          </p>
                        </div>
                      </>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                  </div>
                  {file && (
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>{file.name}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveFile}
                      >
                        移除
                      </Button>
                    </div>
                  )}
                </div>

                {selectedWorkflow?.requiresTheme && (
                  <div className="space-y-2">
                    <Label htmlFor="theme" className="text-sm font-medium">
                      主题描述
                    </Label>
                    <Textarea
                      id="theme"
                      placeholder="例如：未来科技感、甜美可爱、机甲风格等"
                      value={theme}
                      onChange={(event) => setTheme(event.target.value)}
                      rows={3}
                    />
                  </div>
                )}

                {error && (
                  <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 size-4 animate-spin" />
                        生成中...
                      </>
                    ) : (
                      '点击生成'
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleRemoveFile}
                  >
                    重置
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        <Card className="relative">
          <CardHeader>
            <CardTitle>生成预览</CardTitle>
            <CardDescription>
              结果会实时展示，可直接下载或打开原图。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex min-h-[420px] flex-col gap-4">
              <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-lg border border-dashed border-muted-foreground/40 bg-muted/30">
                {imageSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={imageSrc}
                    src={imageSrc}
                    alt="生成结果"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-3 text-muted-foreground">
                    <ImageIcon className="size-10" />
                    <p className="text-sm">等待生成结果，或检查工作流输出。</p>
                  </div>
                )}

                {isSubmitting && (
                  <div className="absolute inset-0 flex items-center justify-center bg-background/70 backdrop-blur-sm">
                    <Loader2 className="size-6 animate-spin text-primary" />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  onClick={handleDownload}
                  disabled={!imageSrc}
                  className="flex items-center gap-2"
                >
                  <Download className="size-4" />
                  {resultImageBase64 ? '下载图片' : '打开原图'}
                </Button>

                {resultImageUrl && !resultImageBase64 && (
                  <span className="truncate text-xs text-muted-foreground">
                    {resultImageUrl}
                  </span>
                )}
              </div>

              {summary && (
                <div className="rounded-lg border bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground">
                  {summary}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
