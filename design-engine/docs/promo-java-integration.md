# Promo 设计工具：Java 系统对接说明

给对方 Java 系统（促销品业务系统）的开发同事看。目标：在他们的页面里用 iframe 打开我们的设计工具，
传一个产品 ID 进来，sales 在里面设计、下载、保存版本。保存的版本存在我们这边（Supabase + R2）。
保存之后要不要回传 / 怎么进他们的流程，**目前待定**，先只留了一个保存事件作为钩子。

接口和参数的完整列表见 [promo-embed.md](./promo-embed.md)。

## 和之前 ERP 模板设置插件的区别

之前给 Java ERP 做的 `/embed/template-setup`：URL 上带一个共享 `key`，产品 ID 通过 postMessage（`INIT_TEMPLATE_SETUP`）传进来，
保存后把结果 postMessage 回 ERP，由 ERP 自己存。

Promo 这次不一样的地方：

| | template-setup（旧） | promo（新） |
|---|---|---|
| 身份 | 一个共享 key，不区分人 | 每个 sales 一个签名 token（谁在用、只看自己的版本） |
| 产品 ID | postMessage 传入 | URL 参数 `product_id` |
| 保存 | 回传给 ERP，ERP 存 | 存在设计工具这边，按 sales 隔离；保存后发事件给宿主 |

用签名 token 而不是共享 key，是因为 sales 之间版本要隔离：共享 key 谁拿到都能冒充任何 sales，
签名 token 由 Java 后端按当前登录的 sales 签发，前端拿不到密钥。

## 1. 我们这边要配的（对方准备好域名后，由我们在 Render 上配）

| 变量 | 值 |
|---|---|
| `PROMO_EMBED_SECRET` | 一串随机密钥，32 位以上（我们最少要求 16 位，但 jjwt 要求 HS256 密钥至少 32 字节），同一份私下交给 Java 后端，**只放服务端** |
| `PROMO_FRAME_ANCESTORS` | 对方页面的 origin，空格分隔，例如 `https://erp.example.com https://test-erp.example.com` |
| `PROMO_IMAGE_HOSTS` | 对方产品图片所在的域名，空格分隔，可写 `*.example.com`。不配时任何公网 https 图片都能用（测试用），正式上线前配上 |
| `PROMO_DEV_TOKENS` | 正式使用前**删掉**（现在是 1，演示页用） |

配了 `PROMO_FRAME_ANCESTORS` 后：只有这些网站能把工具嵌进 iframe，事件也只会发给这些网站。

## 2. Java 后端：签发 sales token

HS256 JWT，用 `PROMO_EMBED_SECRET` 签名。每次打开设计工具时，后端按当前登录的 sales 签一个。

| claim | 必填 | 说明 |
|---|---|---|
| `sub` | 是 | sales 在你们系统里的唯一 ID（不变的那个） |
| `name` | 否 | 显示名 |
| `org` | 否 | 公司 / 租户标识，比如 `ideapromo`；不填为 `default`。版本按 `org + sub` 隔离 |
| `exp` | 是 | 过期时间（秒级时间戳），最长 24 小时，建议 8 小时 |
| `iat` | 否 | 签发时间 |

不依赖任何库的实现见 [examples/PromoTokenSigner.java](./examples/PromoTokenSigner.java)（已和我们的校验代码对过，能通过）：

```java
PromoTokenSigner signer = new PromoTokenSigner(System.getenv("PROMO_EMBED_SECRET"));
String token = signer.sign(sales.getId(), sales.getName(), "ideapromo", 8 * 60 * 60);
```

已经在用 jjwt 的话也可以：

```java
String token = Jwts.builder()
    .subject(sales.getId())
    .claim("name", sales.getName())
    .claim("org", "ideapromo")
    .issuedAt(new Date())
    .expiration(new Date(System.currentTimeMillis() + 8L * 3600 * 1000))
    .signWith(Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8)), Jwts.SIG.HS256)
    .compact();
```

建议给前端一个接口，比如 `GET /promo/design-tool/token`，只对已登录的 sales 返回 `{ "token": "..." }`。
token 过期时前端再调一次拿新的（见第 4 步）。

## 先跑通 demo（还没做签名时）

我们这边演示开关（`PROMO_DEV_TOKENS=1`）开着的时候，可以先不签 token，直接把 sales 的用户 ID 写在 URL 上：

```
https://<设计工具域名>/embed/promo?product_id=<产品 ID>&sales_id=<sales 用户 ID>&sales_name=<名字>&parent_origin=<你们页面的 origin>
```

`sales_id` 不传就用一个假的 sales（`demo-sales`）。这只用于演示：任何人改 URL 就能冒充别的 sales，
所以正式上线时我们会关掉演示开关，到时只认签名 token（同一个 sales ID 放在 token 的 `sub` 里）。

## 3. 前端：打开 iframe

```
https://<设计工具域名>/embed/promo?token=<token>&product_id=<产品 ID>&parent_origin=<你们页面的 origin>
```

- `product_id`：产品 ID，**按字符串传**。ERP 的 ID 是 19 位长整数，转成 JS 数字会丢精度。
  不传则进入"上传自己的产品图"模式。
- `product_image_url`（可选，要和 `product_id` 一起传）：产品图片地址。传了就直接用这张图当底图，不再去查产品库，
  适合产品不在我们 ERP 里的情况。只接受公网 https 地址（配了 `PROMO_IMAGE_HOSTS` 时只接受其中的域名），
  PNG / JPEG / WebP / GIF，最大 15 MB。
- `product_name`（可选）：配合 `product_image_url`，显示在工具顶部的产品名。
- 不传 `product_image_url` 且产品库里找不到这个产品（或没有图片）时，页面显示
  `Product <产品 ID> not found or has no image`，同时发 `PROMO_EDITOR_ERROR`。宿主收到后可以不带 `product_id` 重新打开（自由图稿模式）。
- `parent_origin`：你们页面的 `window.location.origin`。不传就收不到下面的事件。
- 现在产品数据从我们的 ERP 读，测试时用我们 ERP 的产品 ID。以后换产品库只改我们这边，你们传 ID 的方式不变。
- 换产品：直接改 iframe 的 `src` 重新打开即可。
- 不要给 iframe 加 `sandbox`（会拦下载）。高度建议 ≥ 760px。

```html
<iframe id="promo-design" style="width:100%;height:820px;border:0"></iframe>
<script>
  const TOOL = 'https://<设计工具域名>';

  async function getToken() {
    const res = await fetch('/promo/design-tool/token', { credentials: 'include' });
    return (await res.json()).token;
  }

  async function openDesignTool(productId) {
    const params = new URLSearchParams({
      token: await getToken(),
      product_id: String(productId),
      parent_origin: window.location.origin,
    });
    document.getElementById('promo-design').src = `${TOOL}/embed/promo?${params}`;
  }

  window.addEventListener('message', async (e) => {
    if (e.origin !== TOOL) return;
    const msg = e.data || {};
    switch (msg.type) {
      case 'PROMO_EDITOR_READY':
        break; // 加载完成
      case 'PROMO_EDITOR_VERSION_SAVED':
        // { versionId, name, baseType, productId, thumbnailUrl, artworks: [{ url, name, width, height }] }
        // 保存后的流程待定。需要的话可以先把 versionId 记在你们的单据上。
        break;
      case 'PROMO_EDITOR_AUTH_EXPIRED':
        // token 过期：换一个新的塞回去，sales 正在画的东西不会丢
        e.source.postMessage({ type: 'PROMO_HOST_SET_TOKEN', token: await getToken() }, TOOL);
        break;
      case 'PROMO_EDITOR_ERROR':
        // { code: 'product_load_failed', productId, message }，比如产品 ID 找不到
        break;
    }
  });
</script>
```

## 4. 事件一览

设计工具 → 你们页面（只发给 `parent_origin`）：

| type | 字段 | 什么时候 |
|---|---|---|
| `PROMO_EDITOR_READY` | `productId`（没传产品时为 `null`） | 产品主图加载好 / 进入上传底图模式 |
| `PROMO_EDITOR_VERSION_SAVED` | `versionId` `name` `baseType`（`product`/`custom`）`productId` `thumbnailUrl` `artworks` | sales 点保存成功 |
| `PROMO_EDITOR_AUTH_EXPIRED` | `reason` | 接口返回未授权（一般是 token 过期） |
| `PROMO_EDITOR_ERROR` | `code` `productId` `message` | 产品加载失败 |

你们页面 → 设计工具（只接受来自 `parent_origin` 的消息）：

| type | 字段 | 说明 |
|---|---|---|
| `PROMO_HOST_SET_TOKEN` | `token` | 换新 token。必须是同一个 sales（`sub` 相同），换人请重新打开 iframe |

打开时 token 本身就无效（过期、签名不对、密钥没配）时，页面直接显示错误，不会发 `READY`。
建议前端等 `READY` 超过十几秒没来就提示重试。

`thumbnailUrl` 是设计好的产品效果图；`artworks` 是画布上用到的原始设计图（sales 上传的 artwork 原文件），
每项 `{ url, name, width, height }`，按图层从下到上，同一张图只出现一次。

后端也可以按 `versionId` 取版本详情（同样带 `artworks`）：`GET /api/promo/versions/<versionId>`，
请求头 `Authorization: Bearer <同一个 sales 的 token>`。只能取到这个 sales 自己的版本。

## 下载

点 Download：画布上有设计图时下载一个 zip，里面是 `<名称>.png`（效果图）和 `artwork/` 文件夹（每张原始设计图）；
没有设计图时只下载效果图 PNG。

## 5. 待定

- 保存之后的步骤（回传图片 / 设计文件给 Java、关联到报价单或 PO 等）：目前只有 `PROMO_EDITOR_VERSION_SAVED` 事件。
  定下来以后，可以加一个服务端接口让 Java 后端按 `versionId` 取版本详情和高清图。
- 产品库：目前测试用我们 ERP 的产品，以后换成你们的产品库时只改设计工具这边。
