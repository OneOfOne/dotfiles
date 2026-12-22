-- vim.lsp.handlers['workspace/workspaceFolders'] = nil
-- vim.cmd([[autocmd CursorHold,CursorHoldI * lua vim.diagnostic.open_float(nil, {focus=false, max_width=80})]])
vim.lsp.log.set_level('error')
-- vim.api.nvim_create_autocmd('LspAttach', {
-- 	callback = function(args)
-- 		local client = vim.lsp.get_client_by_id(args.data.client_id)
-- 		if client then
-- 			client.server_capabilities.referencesProvider = false
-- 			client.server_capabilities.codeLensProvider = nil
-- 		end
-- 	end,
-- })

return {
	{
		'neovim/nvim-lspconfig',
		opts = {
			format_notify = true,
			diagnostics = {
				-- virtual_text = {
				-- 	source = 'always',
				-- 	prefix = 'icons',
				-- },
				virtual_text = false,
				underline = true,
				float = {
					border = 'rounded',
					source = 'always',
				},
			},
			inlay_hints = {
				enabled = false,
			},
			codelens = {
				enabled = false,
			},
			folds = {
				enabled = false,
			},
			showMessage = {
				messageActionItem = {
					additionalPropertiesSupport = true,
				},
			},
			format = {
				timeout_ms = 1000,
			},
			servers = {
				jsonls = {
					-- commands = {
					-- 	Format = {
					-- 		function() end,
					-- 	},
					-- },
					json = {
						format = {
							enable = false,
						},
					},
				},
				yamlls = {
					settings = {
						redhat = {
							telemetry = { enabled = false },
						},
						yaml = {
							editor = { tabSize = 4 },
							validate = true,
						},
					},
				},
				gopls = {
					-- cmd = { 'gopls', '-logfile=/tmp/gopls.log', '-rpc.trace' },
					settings = {
						gopls = {
							completeFunctionCalls = false,
							usePlaceholders = false,
							analyses = {
								QF1001 = true,
								QF1007 = true,
								QF1011 = true,
								S1008 = true,
								S1011 = true,
								S1016 = true,
								S1021 = true,
								S1025 = true,
								S1029 = true,
								SA1002 = true,
								SA1014 = true,
								SA1027 = true,
								SA1032 = true,
								nilness = true,
								appendclipped = true,
								slicesdelete = true,
								unusedparams = true,
								unusedwrite = true,
								useany = true,
								fillreturns = false,
							},
							staticcheck = true,
							semanticTokens = false,
							gofumpt = true,
						},
					},
				},
				-- tsc = {
				-- 	enabled = false,
				-- 	on_attach = function(client, _)
				-- 		client.server_capabilities.documentFormattingProvider = false
				-- 		client.server_capabilities.documentRangeFormattingProvider = false
				-- 	end,
				-- },
				oxlint = {},
				html = {},
				-- biome = {},
			},
		},
	},
	{
		'nvimtools/none-ls.nvim',
		-- enabled = false,
		optional = true,
		opts = function(_, opts)
			local nls = require('null-ls').builtins
			-- gofumpt doesn't follow gopls's disabled analysises
			-- opts.sources = vim.tbl_filter(function(source)
			-- 	return source ~= nls.formatting.gofumpt
			-- end, opts.sources)

			opts.sources = vim.tbl_extend('force', opts.sources, { --override lazyvim's default sources
				-- nls.diagnostics.golangci_lint,
				nls.formatting.goimports,
				nls.formatting.gofumpt,
				-- ts
				nls.formatting.biome.with({
					args = {
						'check',
						'--write',
						'--unsafe',
						'--formatter-enabled=true',
						'--assist-enabled=true',
						'--stdin-file-path=$FILENAME',
					},
				}),
				--
				-- other
				nls.formatting.shfmt.with({
					filetypes = { 'sh', 'zsh' },
				}),
				nls.code_actions.gitsigns,
			})
			opts.debug = false
			return opts
		end,
	},
	{
		'rachartier/tiny-inline-diagnostic.nvim',
		event = 'LspAttach',
		priority = 1000,
		-- enabled = false,
		opts = {
			options = {
				show_source = {
					enabled = true, -- Enable showing source names
					if_many = false, -- Only show source if multiple sources exist for the same diagnostic
				},
				multilines = {
					enabled = true, -- Enable support for multiline diagnostic messages
					always_show = true, -- Always show messages on all lines of multiline diagnostics
					trim_whitespaces = false, -- Remove leading/trailing whitespace from each line
					tabstop = 4, -- Number of spaces per tab when expanding tabs
				},
				show_all_diags_on_cursorline = true,
				break_line = {
					enabled = true, -- Enable automatic line breaking
					after = 60, -- Number of characters before inserting a line break
				},
			},
		},
	},
}
