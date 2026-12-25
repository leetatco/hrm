<template>
	<view class="page-body">
		<vk-data-table-query ref="queryForm1" v-model="queryForm1.formData" :columns="queryForm1.columns"
			@search="search" @reset="resetForm">
			<template v-slot:voucher_date>
				<vk-data-input-date-time v-model="queryForm1.formData.voucher_date" type="daterange"
					@change="(val) => onDateChange(val, 'voucher_date')"></vk-data-input-date-time>
			</template>
		</vk-data-table-query>

		<!-- 按钮区 -->
		<view>
			<el-row>
				<el-button type="primary" size="small" icon="el-icon-edit-outline"
					v-if="$hasRole('admin') || $hasPermission('finance-voucher-add')"
					@click="exportExcelAll">导出全部</el-button>
			</el-row>
		</view>
		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:custom-right-btns="table1.customRightBtns" :row-no="true" :pagination="true"
			:row-class-name="tableRowClassName" @current-change="currentChange"></vk-data-table>

		<vk-data-dialog v-model="detailDialog.show" title="凭证详情" width="1000px" mode="form"
			:close-on-click-modal="false">
			<el-descriptions :column="2" border style="margin-bottom: 16px;">
				<el-descriptions-item label="凭证号">{{ detailDialog.row.voucher_no }}</el-descriptions-item>
				<el-descriptions-item
					label="凭证日期">{{ formatDate(detailDialog.row.voucher_date) }}</el-descriptions-item>
				<el-descriptions-item
					label="日记账账户">{{ detailDialog.row.accounts?detailDialog.row.accounts.name:'' }}</el-descriptions-item>
				<el-descriptions-item
					label="收付款类型">{{ detailDialog.row.biz_type === 1 ? "收款" : "付款" }}</el-descriptions-item>
				<el-descriptions-item
					label="来源类型">{{ detailDialog.row.source_type === "ar" ? "应收" : "应付" }}</el-descriptions-item>
				<el-descriptions-item label="来源数量">{{ detailDialog.row.source_count }}</el-descriptions-item>
				<el-descriptions-item label="总金额">{{ detailDialog.row.total_amount }}</el-descriptions-item>
				<el-descriptions-item
					label="状态">{{ detailDialog.row.status === 1 ? "草稿" : "已保存" }}</el-descriptions-item>
				<el-descriptions-item label="摘要" :span="2">{{ detailDialog.row.summary }}</el-descriptions-item>
				<el-descriptions-item
					label="最后修改人">{{ detailDialog.row.users && detailDialog.row.users.nickname }}</el-descriptions-item>
				<el-descriptions-item label="更新时间">{{ formatDate(detailDialog.row.update_date) }}</el-descriptions-item>
			</el-descriptions>

			<el-table :data="detailDialog.details" border style="width: 100%;">
				<el-table-column prop="party_name" label="客户/供应商" width="180"></el-table-column>
				<el-table-column prop="amount" label="金额" width="120"></el-table-column>
				<el-table-column label="来源类型" width="100">
					<template slot-scope="scope">
						{{ scope.row.source_type === "ar" ? "应收" : "应付" }}
					</template>
				</el-table-column>
				<el-table-column label="年月" width="100">
					<template slot-scope="scope">
						{{ scope.row.main ? scope.row.main.year + "年" + scope.row.main.month + "月" : "" }}
					</template>
				</el-table-column>
				<el-table-column prop="remark" label="备注"></el-table-column>
			</el-table>
		</vk-data-dialog>

		<!-- 保存摘要 -->
		<vk-data-dialog v-model="summaryDialog.show" title="保存凭证摘要" width="600px" mode="form"
			:close-on-click-modal="false">
			<el-form label-width="80px">
				<el-form-item label="摘要">
					<el-input v-model="summaryDialog.summary" type="textarea" :rows="3"></el-input>
				</el-form-item>
				<el-form-item>
					<el-button type="primary" @click="submitSummary">保存</el-button>
					<el-button @click="summaryDialog.show = false">取消</el-button>
				</el-form-item>
			</el-form>
		</vk-data-dialog>
	</view>
</template>

<script>
	let vk = uni.vk;
	let originalForms = {};

	export default {
		data() {
			return {
				detailDialog: {
					show: false,
					row: {},
					details: []
				},
				table1: {
					action: "admin/finance/voucher/sys/getList",
					customRightBtns: [{
							title: "详细",
							type: "primary",
							icon: "el-icon-view",
							show: () => this.$hasRole("admin") || this.$hasPermission("finance-voucher-view"),
							onClick: (item) => {
								this.openDetail(item);
							}
						},
						{
							title: "保存摘要",
							type: "success",
							icon: "el-icon-edit",
							show: () => this.$hasRole("admin") || this.$hasPermission("finance-voucher-edit"),
							onClick: (item) => {
								this.openSummary(item);
							}
						}
					],
					columns: [{
							key: "voucher_no",
							title: "凭证号",
							type: "text",
							width: 180
						},
						{
							key: "voucher_date",
							title: "凭证日期",
							type: "text",
							width: 120,
							formatter: (val) => this.formatDate(val)
						},
						{
							key: "accounts.name",
							title: "日记账账户",
							type: "text",
							width: 180
						},
						{
							key: "biz_type",
							title: "类型",
							type: "text",
							width: 80,
							formatter: (val) => val === 1 ? "收款" : "付款"
						},
						{
							key: "source_type",
							title: "来源",
							type: "text",
							width: 80,
							formatter: (val) => val === "ar" ? "应收" : "应付"
						},
						{
							key: "source_count",
							title: "来源数",
							type: "number",
							width: 80
						},
						{
							key: "total_amount",
							title: "总金额",
							type: "number",
							width: 120
						},
						{
							key: "summary",
							title: "摘要",
							type: "text",
							width: 200
						},
						{
							key: "status",
							title: "状态",
							type: "text",
							width: 90,
							formatter: (val) => val === 1 ? "草稿" : "已保存"
						},
						{
							key: "users.nickname",
							title: "最后修改人",
							type: "text",
							width: 120,
							show: ["detail"]
						},
						{
							key: "update_date",
							title: "更新时间",
							type: "time",
							width: 160,
							show: ["detail"]
						}
					],
					selectItem: ""
				},
				queryForm1: {
					formData: {},
					columns: [{
							key: "voucher_no",
							title: "凭证号",
							type: "text",
							width: 160,
							mode: "%%"
						},
						{
							key: "voucher_date",
							title: "凭证日期",
							type: "datetimerange",
							width: 240,
							mode: "[]"
						},
						{
							key: "biz_type",
							title: "类型",
							type: "select",
							width: 100,
							mode: "=",
							data: [{
									value: 1,
									label: "收款"
								},
								{
									value: 2,
									label: "付款"
								}
							]
						},
						{
							key: "source_type",
							title: "来源",
							type: "select",
							width: 100,
							mode: "=",
							data: [{
									value: "ar",
									label: "应收"
								},
								{
									value: "ap",
									label: "应付"
								}
							]
						},
						{
							key: "status",
							title: "状态",
							type: "select",
							width: 100,
							mode: "=",
							data: [{
									value: 1,
									label: "草稿"
								},
								{
									value: 2,
									label: "已保存"
								}
							]
						},
						{
							key: "account_id",
							title: "日记账账户",
							type: "remote-select",
							width: 180,
							action: "admin/finance/dictionary/sys/getList",
							props: {
								list: "rows",
								value: "_id",
								label: "name"
							},
							actionData: {
								type: "payment_way",
								status: 1,
								pageSize: 1000
							},
							showAll: true
						}
					]
				},
				sourceDialog: {
					show: false,
					details: []
				},
				summaryDialog: {
					show: false,
					_id: "",
					summary: ""
				}
			};
		},
		onLoad(options = {}) {
			this.options = options;
			this.init();
		},
		methods: {
			init() {
				originalForms["queryForm1"] = vk.pubfn.copyObject(this.queryForm1);
			},
			formatDate(val) {
				if (!val) return "";
				const d = new Date(val);
				if (isNaN(d.getTime())) return val;
				return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
			},
			tableRowClassName({
				row
			}) {
				return row && row.from_ar_ap === 1 ? "voucher-row" : "";
			},
			resetForm() {
				vk.pubfn.resetForm(originalForms, this);
			},
			search() {
				this.$refs.table1.search();
			},
			currentChange(val) {
				this.table1.selectItem = val;
			},
			async openDetail(item) {
				if (!item || !item._id) return;
				const res = await vk.callFunction({
					url: "admin/finance/voucher/sys/getSourceDetail",
					title: "加载明细...",
					data: {
						voucher_id: item._id
					}
				});
				this.detailDialog.row = item;
				this.detailDialog.details = (res.code === 0 && res.details) ? res.details : [];
				this.detailDialog.show = true;
			},
			openSummary(row) {
				if (!row || !row._id) return;
				this.summaryDialog._id = row._id;
				this.summaryDialog.summary = row.summary || "";
				this.summaryDialog.show = true;
			},
			async submitSummary() {
				const res = await vk.callFunction({
					url: "admin/finance/voucher/sys/update",
					title: "保存中...",
					data: {
						_id: this.summaryDialog._id,
						summary: this.summaryDialog.summary
					}
				});
				if (res.code === 0) {
					vk.toast("已保存");
					this.summaryDialog.show = false;
					this.$refs.table1.refresh();
				} else {
					vk.alert(res.msg || "保存失败");
				}
			},
			onDateChange(val, field) {
				vk.myfn.onDaterangeChange(this, val, field);
			},
			exportExcelAll() {
				this.$refs.table1.exportExcel({
					fileName: "凭证明细",
					title: "正在导出数据...",
					columns: this.table1.columns,
					pageIndex: 1,
					pageSize: -1
				});
			},
		}
	};
</script>

<style lang="scss" scoped>
	.page-body {}

	::v-deep .voucher-row {
		background-color: #fffbe6 !important;
	}
</style>