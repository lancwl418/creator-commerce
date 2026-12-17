# Promo 设计工具（嵌入版）

给促销品系统用的独立入口，和 POD 设计器共用画布内核，但页面、面板、存储都是单独的。
现有 `/editor`、`/embed`、`/embed/template-setup` 不受影响。

## 入口

```
/embed/promo?token=<sales token>&product_id=<产品 ID>&parent_origin=<宿主 origin>
```

- `token`（正式必填）：宿主签发的 sales 身份，见下。sales 的用户 ID 就放在 token 的 `sub` 里。
- `sales_id` / `sales_name`（仅演示）：`PROMO_DEV_TOKENS=1` 时可以不带 token，直接在 URL 上写 sales ID 和名字；
  两个都不写就用假的 sales `demo-sales`。演示开关关掉后这两个参数无效，必须带 token。
- `product_id`（可选）：有则加载产品首图做底图；没有则让 sales 上传自己的产品图。
- `product_image_url` + `product_name`（可选，需带 `product_id`）：宿主自己的产品图，传了就用它当底图、不查产品库。
  经 `/api/promo/base-image` 取图：只允许公网 http(s)（不允许 IP、内网域名、带账号密码的地址），解析后的地址也必须是公网，
  配了 `PROMO_IMAGE_HOSTS` 时只允许其中的域名；只收 png/jpeg/webp/gif，≤15MB，10 秒超时，最多 3 次跳转。
- `parent_origin`（可选）：宿主页面的 origin（如 `https://promo.example.com`）。填了才会向宿主 postMessage。

## Sales token（Java 侧签发）

HS256 JWT，密钥 = `PROMO_EMBED_SECRET`（至少 16 位，两边一致）。

| claim | 说明 |
|---|---|
| `sub` | sales 唯一 ID（必填） |
| `name` | 显示名 |
| `org` | 组织/租户，默认 `default` |
| `iat` / `exp` | 秒级时间戳，有效期最长 24 小时，建议 8 小时 |

版本按 `org + sub` 隔离：每个 sales 只能看到、改、删自己的版本。

## 和宿主的消息（仅当带了 parent_origin）

`parent_origin` 配了 `PROMO_FRAME_ANCESTORS` 时必须在其中，否则不发事件。

发给宿主：

- `PROMO_EDITOR_READY` `{ productId }`（没传产品时为 `null`）
- `PROMO_EDITOR_VERSION_SAVED` `{ versionId, name, baseType, productId, thumbnailUrl, artworks }`
  （`artworks`：`[{ url, name, width, height }]`，画布上的原始设计图，从 design 里取出，不另存数据库列）
- `PROMO_EDITOR_AUTH_EXPIRED` `{ reason }`
- `PROMO_EDITOR_ERROR` `{ code, productId, message }`

宿主发进来（只接受 `parent_origin`）：

- `PROMO_HOST_SET_TOKEN` `{ token }`：换新 token，必须同一个 sales

Java 系统的对接步骤和签名示例见 [promo-java-integration.md](./promo-java-integration.md)。

## 接口（都要 `Authorization: Bearer <token>`）

- `GET  /api/promo/session`
- `GET  /api/promo/products/:id`
- `GET  /api/promo/base-image?url=`（不需要 token，见上面的检查规则）
- `POST /api/promo/uploads`（multipart `file`，png/jpg/webp，≤10MB）
- `GET  /api/promo/versions?base=product&product_id=&q=` / `?base=custom&q=`
- `POST /api/promo/versions`
- `GET|PATCH|DELETE /api/promo/versions/:id`（`GET` 和 `POST` 返回的 version 带 `artworks`）

## 环境变量

| 变量 | 作用 |
|---|---|
| `PROMO_EMBED_SECRET` | token 签名密钥（正式必填） |
| `PROMO_DEV_TOKENS=1` | 打开演示页 `/promo-dev` 和 `/api/promo/dev-token`。**正式环境不要开** |
| `PROMO_VERSION_STORE` | `supabase` 或 `memory`；不填时有 Supabase 配置就用 Supabase，否则内存（重启即丢，仅演示） |
| `SUPABASE_URL`（或 `NEXT_PUBLIC_SUPABASE_URL`）+ `SUPABASE_SERVICE_ROLE_KEY` | 版本存储 |
| `PROMO_PRODUCT_SOURCE` | 产品来源，目前只有 `erp`（默认） |
| `PROMO_FRAME_ANCESTORS` | 允许嵌入的宿主 origin，空格分隔；不填则不限制 |
| `PROMO_IMAGE_HOSTS` | `product_image_url` 允许的域名，空格分隔，支持 `*.example.com`；不填则任何公网 https 域名 |
| 现有 `ERP_*`、`R2_*` | 产品数据、图片存储。未配 R2 时图片以 data URL 存在版本里（仅演示） |

数据库：在 Supabase 执行 `supabase/migrations/043_promo_design_versions.sql`。

## 换产品库

在 `src/lib/promo/productSource.ts` 新增一个实现 `PromoProductSource`（`getProduct(id)` 返回名称、编号、首图 URL），
在 `getPromoProductSource()` 里按 `PROMO_PRODUCT_SOURCE` 选用即可。版本表记录了 `product_source`，不同来源的 ID 不会混。

## 本地 / 演示

```
PROMO_DEV_TOKENS=1 pnpm dev
```

打开 `/promo-dev`，选假的 sales 和 ERP 产品，点 Open product。切换 sales 可以看到版本互相隔离。
