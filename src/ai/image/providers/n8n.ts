const isHttpUrl = (value: string) => /^https?:\/\/\S+/i.test(value);

interface N8nImageResponse {
  image?: string;
  image_url?: string;
  base64?: string;
  data?: {
    image?: string;
    image_url?: string;
    base64?: string;
    url?: string;
    display_url?: string;
  };
  result?: string;
  error?: string;
  message?: string;
  summary?: string;
  url?: string;
  imageUrl?: string;
}

const extractBase64Image = (payload: N8nImageResponse): string | undefined => {
  if (!payload) {
    return undefined;
  }

  const candidates = [
    payload.image,
    payload.base64,
    payload.result,
    payload.data?.image,
    payload.data?.base64,
  ];

  return candidates.find(
    (value) =>
      typeof value === 'string' &&
      value.trim().length > 0 &&
      !isHttpUrl(value.trim())
  );
};

const extractImageUrl = (payload: N8nImageResponse): string | undefined => {
  if (!payload) {
    return undefined;
  }

  const candidates = [
    payload.imageUrl,
    payload.image_url,
    payload.url,
    payload.result,
    payload.data?.display_url,
    payload.data?.url,
    payload.data?.image_url,
    payload.image,
  ];

  const url = candidates.find(
    (value) => typeof value === 'string' && isHttpUrl(value)
  );

  return url ? url.trim() : undefined;
};

const callN8nWebhook = async (
  payload: Record<string, unknown> | FormData,
  attempt = 1
): Promise<N8nImageResponse> => {
  const webhookUrl = process.env.N8N_EXTRA_IMAGE_WEBHOOK_URL;

  if (!webhookUrl) {
    throw new Error('N8N webhook URL 未配置');
  }

  const headers: Record<string, string> = {};

  if (!(payload instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const authToken = process.env.N8N_EXTRA_IMAGE_AUTH_TOKEN;
  if (authToken) {
    const headerName =
      process.env.N8N_EXTRA_IMAGE_AUTH_HEADER?.trim() || 'Authorization';
    headers[headerName] = authToken;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
      cache: 'no-store',
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `n8n webhook 请求失败，状态码 ${response.status}，响应：${errorText}`
      );
    }

    const contentType = response.headers.get('content-type') ?? '';
    const bodyText = await response.text();

    let data: N8nImageResponse;
    try {
      if (contentType.includes('application/json')) {
        data = bodyText ? (JSON.parse(bodyText) as N8nImageResponse) : {};
      } else if (
        bodyText.trim().startsWith('{') ||
        bodyText.trim().startsWith('[')
      ) {
        data = bodyText ? (JSON.parse(bodyText) as N8nImageResponse) : {};
      } else {
        const trimmed = bodyText.trim();
        if (trimmed.length === 0) {
          data = {};
        } else if (isHttpUrl(trimmed)) {
          data = { imageUrl: trimmed };
        } else {
          data = { image: trimmed };
        }
      }
    } catch (error) {
      throw new Error(
        `无法解析 n8n webhook 返回的 JSON 数据: ${bodyText.slice(0, 200)}`
      );
    }

    if (data.error || data.message) {
      throw new Error(data.error ?? data.message ?? 'n8n webhook 返回错误信息');
    }

    return data;
  } catch (error) {
    const shouldRetry =
      attempt < 3 &&
      (error instanceof Error
        ? (error as Error & { code?: string }).code === 'UND_ERR_SOCKET'
        : false);

    if (shouldRetry) {
      const backoff = 1000 * attempt;
      console.warn(
        `[n8n] 请求失败，第 ${attempt} 次重试，原因:`,
        error instanceof Error ? error.message : error
      );
      await new Promise((resolve) => setTimeout(resolve, backoff));
      return callN8nWebhook(payload, attempt + 1);
    }

    throw error;
  }
};

export async function triggerN8nImage(prompt: string): Promise<string> {
  const data = await callN8nWebhook({ prompt });
  const base64Image = extractBase64Image(data);

  if (!base64Image) {
    throw new Error('n8n webhook 返回结果缺少 base64 图像数据');
  }

  return base64Image.replace(/^data:image\/[^;]+;base64,/, '');
}

interface TriggerN8nWorkflowParams {
  workflow: 'figure' | 'restore';
  file: Blob;
  theme?: string;
  fileName?: string;
}

export interface N8nWorkflowResult {
  image?: string;
  imageUrl?: string;
  summary?: string;
  raw: N8nImageResponse;
}

export async function triggerN8nWorkflow(
  params: TriggerN8nWorkflowParams
): Promise<N8nWorkflowResult> {
  const formData = new FormData();

  formData.append('data0', params.file, params.fileName || 'upload.png');

  formData.append('玩法', params.workflow === 'restore' ? '1' : '0');

  if (params.theme) {
    formData.append('主题', params.theme);
  }

  const data = await callN8nWebhook(formData);
  const base64Image = extractBase64Image(data);
  const imageUrl = extractImageUrl(data);

  if (!base64Image && !imageUrl) {
    console.warn('[n8n] 未检测到图像数据', data);
  }

  return {
    image: base64Image
      ? base64Image.replace(/^data:image\/[^;]+;base64,/, '')
      : undefined,
    imageUrl,
    summary: typeof data.summary === 'string' ? data.summary : undefined,
    raw: data,
  };
}
