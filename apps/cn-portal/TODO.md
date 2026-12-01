# cn-portal 待办

> 中国卖家平台选品产品模块 v1。依据《中国卖家上架选品系统·产品模块 需求与技术方案 v1》。
> 已完成：app 骨架、选品列表页、详情页、ERP 分级取价（解析 pricingGroups）、3 张平台表、Docker/Render 部署配置。

## 一、待业务确认（阻塞取价准确性）

- [ ] **选品展示价口径**：当前算「空白衣售价 + 单面 face_1 印花售价」，按等级组名（VIP/批发）匹配。
      样本数据 blankPrice 全为 0，无法从数据反推，需确认：是否只算空白衣价 / 是否含双面 face_2。
      影响验收 #2（价格与 ERP 逐项一致）。见 `packages/shared/src/erp/pricing.ts`。
- [ ] **是否对卖家展示供应商名称**（文档待确认 #4）：当前默认不展示。关系平台价值/绕过风险。
- [ ] **起订量是否启用下单校验**（文档待确认 #6）：当前只录字段、只提示、不拦截。

- [ ] **哪些 ERP 产品状态可以给卖家看**：目录目前不按状态过滤，ERP 里的草稿（status=0）、
      审批中（1）、通过（2）都会显示。需确认只展示哪些状态 / 是否按 shelfStatus 过滤。
- [x] **卖家等级用 ERP 的「中国商家」**（2026-10-06 决定）：卖家默认归 `CN_MERCHANT`；产品没有
      「中国商家」定价组时按 VIP 取价（`TIER_PRICE_FALLBACK`）。2026-10-06 的 ERP 数据里没有任何产品
      配了该等级的定价组，所以现在全部产品显示的是 VIP 价。
- [ ] **ERP 给产品配「中国商家」定价组**：配上后 cn-portal 自动改用该组。目前按定价组名称
      「中国商家」匹配，这个名称还没有真实数据验证过；ERP 配好第一个产品后核对一次。
- [x] **目录只展示 `chinamerchant` 业务线的产品**（2026-10-06 决定）：按商品字段 prodSupport 过滤
      （`isOfferedToCnSellers`），列表和详情共用。2026-10-06 时 ERP 205 个产品里只有 1 个
      （OLA26090001）开了这条业务线，其余产品要在 ERP 里勾选后才会出现在目录。

- [ ] **印花价为 0 的含义**：ERP 里有的工艺单面或双面售价是 0（例如单面 0、双面 0.48）。
      页面目前照原值显示 $0.00，起价也按 0 计入。需确认 0 是「免费」还是「未报价」。
- [x] **一个产品有多个供应商报价时卖家看哪个**（2026-10-14 决定：按 ERP 的默认供应商）：ERP 产品上有
      `mainSupplierId`（2026-10-14 的 205 个产品里 201 个有值，且都能对上 `suppliers[].supplierId` /
      `pricingGroups[].supplierId`；`vendor` 就是主供应商名）。取价（起价、价格明细、同步/下单成本、
      可上传面数）只用主供应商在该等级的定价组；主供应商没配该等级的报价时才退回其他供应商的组；
      没标主供应商的产品沿用旧行为（全部组都算）。见 `packages/shared/src/erp/pricing.ts` `findTierGroups`。
      详情页「报价方案 1、2…」的多表展示保留，正常只会剩一张表。

- [x] **应用 migration 032**（2026-10-14 已在生产库执行，并用 admin 账号实测登录 / 改名 / 清除）：建 `cn_supplier_settings`
      （供应商显示名，登录用户可读、仅 is_admin 可写），并建平台管理员账号：用户名 `admin`（实际邮箱
      `admin@cn-portal.local`）/ 密码 `admin12345`，同时写入 `admin_users`（role=admin）和 `creators`（cn_seller）。
      登录页账号框不带 @ 时自动补 `@cn-portal.local`（`lib/sellers/login-identifier.ts`）。管理员不在 ERP 建客户。
      **上线后请改密码**（Supabase → Authentication → Users，待办）。SQL 用的是 `extensions.crypt`，
      pgcrypto 不在 extensions schema 的项目需改成对应 schema。
- [x] **目录按默认供应商筛选 + 供应商显示名设置**（2026-10-14）：列表卡片和详情页标出默认供应商；
      筛选栏多于一家供应商时出现「供应商」pills（URL 参数 `supplier`）。管理员导航多一项「设置」→
      `/settings/suppliers`，按供应商填显示名，留空回到 ERP 原名（报价上的 name，缺省 vendor）。
      非管理员访问设置页回到选品页；写入另有 RLS 兜底。

- [x] **鑫飞扬产品的规格补充**（2026-11-30）：ERP 里鑫飞扬（主供应商 `2074886351039840257`）的产品缺可印区域尺寸、
      印位明细、直喷工艺、包装尺寸、季节，从鑫飞扬的 FP ERP Open API 补，存平台表 `cn_supplier_product_specs`
      （migration 040，已在生产库执行）。`node scripts/sync-fp-product-specs.mjs`（`--dry` 只看对照）按
      ERP styleCode = FP productNo 对款，可重复执行；根目录 `.env` 需要 `FP_API_URL / FP_XINFEIYANG_APP_KEY /
      FP_XINFEIYANG_SECRET_KEY`（只有脚本用，cn-portal 服务不需要）。详情页新增「规格参数」和「产品描述」
      （ERP 的 description 拆成纯文本块渲染，不直接插 HTML）。价格和库存不同步。
      32 个产品里 26 个对上；FP 没有的款：DG013、DG110、DG506、DG203、DG210、DG103。
- [x] **详情页改版**（2026-11-30）：标题下方是颜色色块（ERP 的 SKU 图 / 色值，点选切主图）；报价只留一处
      （右侧「价格明细」，原来的单个起价和页面下方的大表去掉）；下半部分按字段分 tab（产品描述 / 规格参数 /
      尺码 / 印制指南 / 洗护 / 常见问题，空的不出）。
- [x] **产品内容分字段**（2026-11-30）：ERP 的 description 是一整段 HTML，按小标题拆成独立字段存
      `cn_product_content`（migration 041，已在生产库执行；字段是纯文本块，不存 HTML）。
      `node scripts/sync-product-content.mjs`（`--dry` 只统计）从 ERP 重新拆分写入，`edited = true` 的行不覆盖；
      没有行的产品详情页现拆 ERP 描述。还没有后台编辑界面，要改内容目前只能改库并把 edited 置 true。
- [x] **产品页内批量下单**（2026-11-30）：详情页右侧「批量下单」—— 选颜色 → 填该颜色各尺码数量（换颜色保留已填的，
      可多色）→ 加入批量单（复用 `addToCart`，按白板价）。只在白板可下单且排得成「颜色 × 尺码」时出现
      （`lib/orders/quantity-matrix.ts`）。原来的「下单」页（上传设计 / 填地址）不变。之后接在线支付时从这里走。
- [x] **重新开放「开始设计」**（2026-11-30）：产品页入口整理成三个 —— 批量下单（页内面板）、设计（`/products/[id]/design`，
      与 Creator Portal 同一个 Design Engine、同一流程：保存 → 建产品草稿 → `/my-products/[id]/sync`）、线下手工单
      （原「下单」，`/products/[id]/order`）。「仅同步白板」入口去掉（/sync 路由仍在）。
      没配印刷模板（printTemplate）的产品，设计器现在只用一张产品正图做画布（Design Engine
      `erpProductConverter` 的兜底，之前是每张产品图一个面，Creator Portal 同样受影响），可印区域是默认的居中 60%。
      编辑器取产品数据的缓存改为挂在 globalThis、首次读取后 30 秒内可重复读（iframe 连着加载两次时第二次拿不到数据）。
      **上线需要**：部署 design-engine 和 cn-portal；cn-portal 服务配 R2_*（保存设计时上传预览图用）。
      本地只验证到编辑器正常打开，没有点保存（会在生产库建草稿）。
- [x] **设计后直接填数量加入批量单**（2026-11-30）：设计器保存 → 建产品草稿 → `/my-products/[id]/bulk`（选颜色、
      填各尺码数量，`addDesignedProductToCart`）→ 批量单 → 提交成采购单 → Admin「CN Orders」。不再先进售价与同步页
      （`/my-products/[id]/sync` 路由仍在，设计页加 `?intent=sync` 可走回去）。`cn_cart_items.product_instance_id`
      （migration 042，已在生产库执行）记录该行来自哪个设计器产品，同产品同 SKU 再加时累加；设计图 / 预览图放在
      该行的 design_files（faces = 1，按「空白件价 + 单面印花价」计），所以批量单、采购单详情、Admin 都按带设计的行
      原样展示，采购单条目里带 `product_instance_id`。「我的产品」列表加了「加入批量单」入口。
      本地用 admin 账号实测到「已加入批量单」；没有点提交（购物车里还有别的测试行）。
- [x] **各颜色效果图改成按需、快速生成**（2026-11-30）：设计器保存时逐色合成效果图要回 ERP 下载每个颜色的原图
      （DG505 7 色实测 49 秒），cn-portal 的保存不再做（嵌入地址带 `variant_previews=0`，Design Engine 认这个参数；
      Creator Portal 不传，行为不变）。改为：① 填数量页把图案按保存的位置直接叠在所选颜色的产品图上
      （`DesignedPreview`，切颜色即时变）；② 加入批量单时只给下单的颜色在服务端合成一张存 R2
      （`design-preview.server.ts`，底图用 R2 里缓存的 900px 缩略图，已合成过的按 key 复用，实测命中缓存 0.2–0.4 秒），
      写进该行 design_files 的 preview_url，批量单 / 采购单详情 / Admin CN Orders 各颜色的效果图都显示。
      两处用同一份摆放计算（`design-placement.ts`）。产品上已有 `variant_preview_urls` 时直接用。
      注意：`product_configurations.layers` 里的图片是 data: URL（一张图约 0.5MB），读取时按顺序换成 `design_artwork_urls`，不下发到浏览器。
- [ ] **鑫飞扬颜色对照表**：两边颜色叫法不同（ERP grey / Apricot / rose red / DKGrey，FP Charcoal 或 Sport Grey /
      Natural / Azalea 或 Coral Silk …），同一个 ERP 颜色在不同款对应的 FP 颜色还不一样。同步脚本只收名字能对上的
      颜色（88 个），其余要逐款人工对照后再补；推单给 FP 时的 SKU 映射也依赖这张表。
- [ ] **DG505 印位不一致**：ERP 标了 front / back / left / right，FP 只有正面、背面两个印位，需和鑫飞扬确认袖子能不能印。

## 做法 1 分步计划（2026-10-11 决定：复用 Creator Portal 的店铺 / 产品 / 订单链路）

产品页两个入口：「同步店铺」→ 开始设计（Creator Portal 同款流程）/ 仅同步白板；「下单」→ 上传设计 / 白板 bulk order。

- [x] **第 1 步 · 数据模型合并**：中国卖家并入 `creators`（`user_type = cn_seller`，migration 029，2026-10-11 已执行），
      cn-portal 与 Admin 改读写 `creators`；`cn_sellers` 已废弃。
- [x] **第 2 步 · 连接自己的 Shopify**：Shopify 授权逻辑抽到 `packages/shared/src/shopify`（两个 app 的
      `/api/shopify/auth`、`/callback` 都用它），cn-portal 加「我的店铺」`/stores`，店铺记录共用
      `creator_store_connections`。订单 webhook 指向 Creator Portal（`SHOPIFY_WEBHOOK_BASE_URL`，缺省 `APP_URL`）。
      **上线前**：Shopify App 的 Allowed redirection URL(s) 加 `https://cn-portal.onrender.com/api/shopify/callback`。
      产品同步、订单回流逻辑仍在 Creator Portal 的路由里，第 3 步再抽。
- [x] **第 3 步 · 仅同步白板**：产品页「同步店铺 → 仅同步白板」→ `/products/[id]/sync` 选 variant、填售价、选图 →
      建 `sellable_product_instances` 记录（`product_template_id = erp-<id>`）→ 共享的 `syncProductToStore`
      推到 Shopify；新增「我的产品」`/my-products`。Creator Portal 的 sync-product 路由也改调共享逻辑。
      成本 = 该等级的空白件售价（色档价优先；多组定价取第一组有价的档）；空白件价为 0 或缺失的 variant
      不能按白板同步（`pod_only` 产品整体不可）。订单页待下一步。
- [x] **第 3 步 · 开始设计**：产品页「开始设计」→ `/products/[id]/design` 嵌入 Design Engine（产品数据经本站
      `/api/erp/products-cache` 下发，已去掉供应商报价、定价分组、SKU 成本）→ 保存后用共享的
      `createProductsFromDesignPayload` 建草稿（预览图经 `/api/upload-r2` 上 R2）→ `/my-products/[id]/sync`
      设售价、同步。带设计的成本 = 空白件价 + 第一种工艺的单面印花价（与目录起价口径一致）。
      **部署前**：cn-portal 服务需配 R2_*（环境组里没有，只在 design-engine 服务上）。Design Engine 的
      `NEXT_PUBLIC_ALLOWED_ORIGINS` 只管它自己的 API 的 CORS，cn-portal 不调那些接口，不用改。
- [x] **第 3 步 · 订单页**：`/orders` 列出 `creator_orders`（店铺订单经 Creator Portal 的 webhook 回流）。
      仅列表，无详情和发货操作。
- [x] **第 4 步 · 下单（不接支付的人工流程）**：产品页「白板下单」`/products/[id]/order`、「上传设计」
      `/products/[id]/order/designed`（按 ERP `printPositions` 的每个面上传设计图 + 预览图，设计了 N 面按 face_N
      计价，文件存 R2）；采购单表 `cn_bulk_orders`（migration 030），提交后「待确认」；卖家在「订单」页看采购单，
      Admin `/dashboard/cn-orders` 确认 / 取消。
- [x] **批量下单 / 表格下单**：产品页「加入批量单」→ `/cart`（多产品合成一张采购单，migration 031）；
      `/orders/import` 上传 CSV（单号 / SKU / 数量 + 可选每单收货地址，模板可下载），解析预览无误后一次建多张采购单；
      SKU 按全目录索引（`getSkuIndex`）匹配，只收开放、可上架、有白板价的 SKU。migration 030 / 031 已于 2026-10-11 执行。
- [x] **下单入口合并 + 同步店铺暂时下线**（2026-10-15）：产品页「同步店铺」置灰标「即将上线」（/sync、/design 路由保留未删）；
      「上传设计 / 白板下单 / 加入批量单」合并为一个「下单」入口 → `/products/[id]/order` 统一下单页：上传设计可选
      （不传 = 白板，传 N 面按 face_N 计价，`createDirectOrder`），没有白板价的产品必须上传设计；页内「加入批量单」
      按钮（白板专用，选了设计后隐藏，intent=cart 复用 addToCart）。旧路由 `/order/designed`、`/add-to-cart` 改为重定向。
      订单页新增「创建订单」→ `/orders/new` 搜索选产品后进统一下单页。
- [x] **批量单支持带设计的产品（migration 033 已于 2026-10-15 在生产库执行，用 `node scripts/migrate.js 033` 单跑并验证了字段和部分唯一索引）**：`cn_cart_items` 加
      `design_files / faces`（033：白板行同 SKU 仍唯一累加，带设计的行各自独立，部分唯一索引）；「加入批量单」
      支持传了设计的行（文件加入时就传 R2，按面数计价），购物车按「产品 + 设计」分组展示；结算时设计文件
      下沉到采购单 items[]（单产品直接下单仍存单级 design_files），含设计条目的多产品单 order_type=designed；
      卖家采购单详情 / Admin cn-orders 都会汇总展示条目级设计文件。创建订单流程 = 选产品 → 加入批量单 →
      继续添加 → 一次提交。
      不同供应商分开展示：批量单页和创建订单的选品列表按默认供应商分组；下单时条目快照 `supplier_name`
      （管理员自定义显示名优先），采购单详情和 Admin 列表随条目展示。目前多供应商仍合成一张采购单，
      只是展示分组；要按供应商自动拆单的话在 checkoutCart 里按 supplier 分组插入即可。
- [x] **订单号 + 推送工厂预处理（migration 035 已于 2026-11-06 在生产库执行并回填，现有订单从 CN1000 起编号）**：
      `cn_bulk_orders` 加 `order_number`（序列 1000 起，界面显示 `CN<number>`，卖家列表/详情和 Admin 均展示）和
      `push_suppliers`（运营按产品改选推送工厂的预选，JSONB，按 erp_product_id 记 supplier_id/name/quote_id）。
      Admin cn-orders：条目表加 Factory 列（改选优先于下单快照）；待推送的单（未取消且无 erp_order_id）按产品
      显示「Push factory」比价下拉 —— 从 ERP 产品 `suppliers[]` 原始报价算各工厂做本单的成本（空白件价
      `sizeTiers[].colorTiers[].price` + 设计单的 `crafts[].costByTier` face_N），选最便宜之外的工厂会提示差价；
      选回主供应商 = 清除覆盖。成本解析在 `packages/shared/src/erp/supplier-cost.ts`（含单测），只在服务端/Admin 用，
      不下发卖家。**部署前：Admin 服务需配 ERP_API_BASE_URL / ERP_APP_KEY / ERP_SECRET_KEY**（没配时订单页正常、只是没有比价）。
- [x] **采购单直推工厂（2026-11-06，migration 036 已在生产库执行；推送方向改为直推工厂，不走 ERP 推单）**：
      移植 order-workbench 的 RIIN / Linmiao 客户端（MD5(body+"::"+secretKey) 签名）到 `apps/admin/src/lib/factory/`。
      `cn_factory_suppliers`（工厂接入 + ERP 供应商映射，密钥存环境变量名；已 seed jjspromo（对上 JJS 的
      ERP supplierId）/ xinfeiyang / linmiao），`cn_factory_pushes`（成功一推一条，platform_oid =
      `CN<order_number>-<factory key>` 唯一防重）。Admin cn-orders：已确认的单「Push to factory」——按
      push_suppliers 改选（否则产品默认供应商）分组工厂 → ERP skuMaps 取 factoryCode（款号从中剥出）、
      工厂报价作价、设计面 front/back → printPosition 1/2、白板用 "[不打印]" 标记 → **只下单到工厂「待推送」**
      （RIIN 不调 pushOrder，人工在工厂后台核对后推生产；Linmiao 要在其后台传面单）。失败不落库、界面可重试。
      **部署前：Admin 服务需配 RIIN_API_URL / RIIN_JJSPROMO_SECRET_KEY / RIIN_XINFEIYANG_SECRET_KEY /
      FACTORY_API_URL / FACTORY_API_SECRET_KEY（与 order-workbench 同账号）**。
      **2026-11-06 补齐（migration 037 已执行）**：① 工厂状态/物流回查——cn-orders 页「Sync factory status」
      手动刷新 + `POST /api/cron/sync-factory-status`（Bearer CRON_SECRET，service role）给外部调度器定时调；
      状态 ≥4 自动记 pushed_at，4~12 之间回查运单号，反审（状态 3）红标提示人工处理；终态 12/13/15 不再查。
      ② ERP 供应商映射补齐：鑫飞扬美履 → xinfeiyang、林淼独立站 → linmiao（ai定制 / 育创谷 / 休斯敦无工厂
      系统，推送时报「无工厂映射」）。③ CSV 导入单条目本就带 erp_product_id，可正常推送。
      待做：工厂反审的处理工单流（workbench 的 rejectionStatus 三态可参考）；cron 调度器在 Render 上配置。
- [ ] **第 4 步 · 支付**：支付（Plaid 或 Stripe）待定。原「推 ERP 创建订单 `HyHUQiWD`」方案已被直推工厂取代，
      `erp_order_id / erp_sync_status` 字段保留备用。
- [ ] **设计器下单**：目前从「我的产品」对设计器建的产品也能下单（按单面计价），产品页「上传设计」走上传文件，不走设计器。

## 二、待接入（工程）

- [x] **应用 migration 023 / 024**：2026-10-06 已在生产库执行。024 为三张表开启 RLS、只开放读取，
      写入需走服务端密钥。注意 `_migrations` 里没有 020–022 的记录（它们已手动应用），
      直接跑 `pnpm db:migrate` 会重跑这三个，执行前先看 `pnpm db:status`。
- [x] **应用 migration 027 / 028**（2026-10-11 已执行）。
- [x] **应用 migration 025 / 026**（2026-10-06 已执行）：
      025 给 `cn_seller_tier` 枚举增加 `CN_MERCHANT`，未执行时按该等级查询 `seller_product_visibility`
      会报错（22P02），选品页打不开。026 新建卖家账户表 `cn_sellers`，并修改 auth.users 的注册触发器
      `handle_new_user`：从 cn-portal 注册的用户只建卖家账户，不再建 Creator 记录。
      026 未执行时注册页会提示「注册暂未开放」，不会创建用户。
- [x] **卖家注册 / 登录**：`/register`、`/login`，与 Creator Portal 共用 Supabase Auth。选品页需要登录
      （`src/proxy.ts`），价格等级取自 `cn_sellers.seller_tier`（`requireSeller`），cookie 占位已删除。
      新账户一律是 `CN_MERCHANT`；卖家不能自己改等级（表对登录用户只读）。
- [x] **调整卖家等级的入口**：Admin 后台 `/dashboard/cn-sellers` 列出卖家、可改等级、显示 ERP 同步状态
      （migration 028 给 admin 加读写策略）。等级改动暂不回写 ERP，等「编辑客户」接口授权后再做。
- [ ] **已有 Creator Portal 账号的邮箱不能再注册卖家**：两边共用登录体系，同一邮箱只有一个用户；
      这类用户登录 cn-portal 会提示「该账户未开通卖家平台」。需要时再做「为已有账号开通卖家」。
- [x] **找回密码**：`/forgot-password` 发重设邮件，`/reset-password` 设新密码；邮件链接落到 `/auth/confirm`
      换取会话（兼容 `?code=` 和 `?token_hash=`），注册验证邮件也改为回到本站。
      上线前要在 Supabase → Authentication → URL Configuration 的 Redirect URLs 里加上
      `https://<cn-portal 域名>/auth/confirm`（本地开发加 `http://localhost:3002/auth/confirm`），
      否则链接会跳回项目默认站点（Creator Portal）。可用 `CN_PORTAL_PUBLIC_URL` 固定回跳域名。
      邮件链接需在发起申请的同一浏览器里打开（PKCE）。
- [ ] **卖家账户对接 ERP 客户档案**（代码已接好，等 ERP 给 appKey 授权）：注册成功后 `syncSellerToErp`
      取 ERP 客户等级列表、按等级名找到「中国商家」（id `2094267395165773826`），调「新增客户」（`RIv0P9vK`）
      写入 `custStageId / vipStage`，再用服务端密钥回写 `cn_sellers.erp_customer_id / erp_customer_level_id`；
      失败记为 `erp_sync_status = failed` 并保留原因，登录时重试（migration 027）。
      2026-10-11 实测：当前 appKey 调「新增客户」返回「该appKey未授权当前接口」，等级列表和客户详情可读。
      需要 ERP 侧：① 给 appKey 授权 `RIv0P9vK`（后续编辑客户 `9EqmqMxD` 也要）；② 确认必填字段——示例说 11 个，
      注册只收集公司名、联系人、手机号、邮箱，请求体不编造地址等；③ 确认 `sysOrgCode`（文档 A02A04，
      现有客户记录都是 A02A01）和客户分类 `custSortId`。字段名以现有客户记录为准：等级是 `custStageId / vipStage`。
- [x] **可见性表按等级收紧 RLS**：migration 028 后 `seller_product_visibility` 只读本人等级的行（admin 可读全部）。
- [x] **详情页 variant 精确价**：详情页新增「价格明细」表，按「尺码档 × 色档」列出该等级的空白件售价
      和各工艺单面 / 双面印花售价（`resolveTierPriceTables`）。只列可上架 SKU 覆盖到的尺码和颜色。
      起价与明细同源：空白件售价改为优先取色档价（`colorPrices`），此前只取尺码档的 `blankPrice`。
- [ ] **下单 / 购物车模块**：详情页「加入购物车」现为占位（`AddToCart.tsx`）。
- [ ] **后台缺价清单页**（暂缓，2026-10-06 决定先不做）：`buildCatalog` 已产出 `missingPriceProducts`，需一个运营可见的清单页
      （文档 4.1：让运营知道哪些产品因缺价没上架）。
- [ ] **库存人工导入界面**：每周运营导出供应商库存表上传，按 SKU 更新 `product_stock_snapshot`
      （文档 6.4 / 4.4）。API 确认可用后可换定时任务。

## 三、可选优化

- [x] **ERP 请求与图片代理复用**：CN Portal / Creator Portal / Design Engine 共用请求、签名、
      配置与图片代理；移除硬编码凭据和地址。部署必须配置 `ERP_API_BASE_URL`、`ERP_APP_KEY`、
      `ERP_SECRET_KEY`。非 ERP 图片源需配置 `ERP_IMAGE_ALLOWED_ORIGINS`，代理不自动跟随重定向。
- [x] **列表/详情规则统一**：库存、可见性、MOQ 和名称共用领域函数；已下架/缺价产品详情返回 404。
- [x] **组件与类型组织**：产品 UI 集中到 `src/components/products`，筛选状态放在
      `src/hooks/products`，目录/详情/路由类型集中在 `src/lib/types/catalog.ts`。
      页面入口仅加载和组装；列表/详情共用价格、MOQ 展示组件。
- [x] **详情页加载慢**：改用 ERP 单品详情接口（`rcdCIqkQ`），不再逐页扫描全量列表；ERP 产品数据
      进程内缓存 5 分钟，列表页顺带预热详情；列表和详情加了加载骨架。
- [x] **错误与分页修复**：ERP 业务失败、平台表查询失败不能当作空数据；平台表分页加载；
      详情可跨 ERP 页查找；URL 参数校验、筛选输入重置已修复。
- [ ] **剩余 ERP 展示类型归并**：Creator Portal 的设计器向导仍有历史 ERP 展示模型，后续
      按实际字段逐步适配共享类型，避免直接把展示模型当成完整 ERP 数据契约。
- [x] **列表跨页筛选**：目录改为取回 ERP 全部产品后在本地筛选、排序、分页（每页 40），品类、
      价格排序和计数都是完整目录的结果。ERP 列表接口只有分页参数，不能按业务线筛选；
      全量数据走 5 分钟缓存，缓存失效后的第一次打开要重新拉全量。
- [ ] **价格币种确认**：ERP 当前类型不含币种，页面沿用美元符号展示。需确认 ERP 价格币种，
      再统一列表/详情的金额格式化；不能因界面中文就推断为人民币。
