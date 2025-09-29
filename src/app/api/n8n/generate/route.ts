import { triggerN8nWorkflow } from '@/ai/image/providers/n8n';
import { NextResponse } from 'next/server';

const MAX_FILE_SIZE_MB = 10;

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const workflow = formData.get('workflow');
    const theme = formData.get('theme');

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: '请上传图片文件' }, { status: 400 });
    }

    if (typeof workflow !== 'string' || workflow.trim().length === 0) {
      return NextResponse.json({ error: '请选择工作流类型' }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      return NextResponse.json(
        { error: `图片大小不能超过 ${MAX_FILE_SIZE_MB}MB` },
        { status: 400 }
      );
    }

    const result = await triggerN8nWorkflow({
      workflow: workflow === 'restore' ? 'restore' : 'figure',
      file,
      theme: typeof theme === 'string' ? theme : undefined,
      fileName: 'name' in file ? file.name : undefined,
    });

    console.log('[n8n][generate] success', {
      hasBase64: Boolean(result.image),
      imageLength: result.image?.length ?? 0,
      imageUrl: result.imageUrl,
      hasSummary: Boolean(result.summary),
    });

    return NextResponse.json(
      {
        image: result.image,
        imageUrl: result.imageUrl,
        summary: result.summary,
        raw: result.raw,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('[n8n][generate] error:', error);
    const message =
      error instanceof Error ? error.message : '生成失败，请稍后重试';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
