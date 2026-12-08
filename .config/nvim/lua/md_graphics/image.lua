-- ╭─────────────────────────────────────────────────────────╮
-- │ Inline images for render-markdown: ![alt](path)         │
-- │ Local files as Kitty images (see kitty.lua), drawn as   │
-- │ virtual lines below the source line                     │
-- ╰─────────────────────────────────────────────────────────╯

-- config {{{

local kitty = require("md_graphics.kitty")

local M = {}

local BIN = kitty.bin("image")
local KEY = "image\0"
local RADIUS = 40 -- px: the blog's 20px prose img radius at Retina 2x

local query = vim.treesitter.query.parse("markdown_inline", "(image (link_destination) @dest)")

-- }}}
-- handler {{{

---@param buf integer
---@param dest string link destination as written
---@return string? path nil for urls
local function resolve(buf, dest)
	dest = dest:gsub("^<(.*)>$", "%1")
	if dest:match("^%a[%w+.-]*:") then
		return
	end -- shortcut: local files only, fetch urls when needed
	local path = vim.fs.normalize(vim.uri_decode(dest))
	if path:sub(1, 1) == "/" then
		return path
	end
	return vim.fs.joinpath(vim.fs.dirname(vim.api.nvim_buf_get_name(buf)), path)
end

---@param ctx render.md.handler.Context
---@return render.md.Mark[]
function M.parse(ctx)
	local marks = {} ---@type render.md.Mark[]
	if not BIN then
		return marks
	end
	local cols, height = kitty.win_size(ctx.buf)
	local rows = math.max(1, math.min(kitty.MAX_ROWS, math.floor(height / 2)))
	for _, node in query:iter_captures(ctx.root, ctx.buf) do
		local path = resolve(ctx.buf, vim.treesitter.get_node_text(node, ctx.buf))
		local stat = path and vim.uv.fs_stat(path)
		if stat and stat.type == "file" then
			-- shortcut: a resize re-renders at the new size and the old image stays in the terminal until exit
			local key = KEY .. table.concat({ path, stat.mtime.sec, stat.mtime.nsec, cols, rows }, "\0")
			local img = kitty.get(ctx.buf, key, function()
				return {
					BIN,
					path,
					cols * kitty.CELL_W,
					rows * kitty.CELL_H,
					kitty.CELL_W,
					kitty.CELL_H,
					RADIUS,
				}
			end)
			if img then
				local lines = {}
				for r, placeholder in ipairs(img.lines) do
					lines[r] = { { placeholder, img.hl } }
				end
				-- keep the source line and append the image below it: no layout jump when the cursor enters
				local _, _, end_row = node:parent():range()
				marks[#marks + 1] = {
					conceal = false,
					start_row = end_row,
					start_col = 0,
					opts = { virt_lines = lines },
				}
			end
		end
	end
	return marks
end

-- }}}

return M
