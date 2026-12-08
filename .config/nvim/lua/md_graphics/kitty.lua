-- ╭─────────────────────────────────────────────────────────╮
-- │ Kitty graphics via Unicode placeholders (Rex/Kitty)     │
-- │ Rasterize async → transmit once → draw as text cells    │
-- ╰─────────────────────────────────────────────────────────╯
-- NOTE: not vim.ui.img: it places images at screen row/col, so they wouldn't scroll, fold or clip with text
-- NOTE: build the rasterizers once (macOS, Xcode CLT), then restart nvim:
--   d=~/.local/share/nvim/md_graphics; mkdir -p $d && for f in heading image; do
--     swiftc -O -module-cache-path "$(mktemp -d)" ~/.config/nvim/lua/md_graphics/$f.swift -o $d/$f; done

-- config {{{

local M = {}

-- shortcut: cell size measured for Maple Mono in Rex; re-measure after font/zoom/monitor changes
M.CELL_W, M.CELL_H = 19, 42

local PH = '\u{10EEEE}' -- kitty placeholder; first cell carries the row diacritic, the rest are inferred
-- kitty's rowcolumn-diacritics.txt, first 32: ROW[r] marks image row r
-- stylua: ignore
local ROW = vim.tbl_map(vim.fn.nr2char, {
    0x0305, 0x030D, 0x030E, 0x0310, 0x0312, 0x033D, 0x033E, 0x033F, 0x0346, 0x034A, 0x034B, 0x034C,
    0x0350, 0x0351, 0x0352, 0x0357, 0x035B, 0x0363, 0x0364, 0x0365, 0x0366, 0x0367, 0x0368, 0x0369,
    0x036A, 0x036B, 0x036C, 0x036D, 0x036E, 0x036F, 0x0483, 0x0484,
})
M.MAX_ROWS = #ROW
local ID_BASE = vim.fn.getpid() % 4096 * 4096 -- image ids double as 24-bit fg colors

local cache = {} ---@type table<string, false|md_graphics.Image> false = rendering
local next_id = 0

---@class md_graphics.Image
---@field id integer
---@field hl string fg color encodes the image id
---@field lines string[] placeholder text, one per image row

-- }}}
-- helpers {{{

---@param name string rasterizer built by the NOTE above
---@return string? path nil when not built
function M.bin(name)
    local path = vim.fn.stdpath('data') .. '/md_graphics/' .. name
    return vim.fn.executable(path) == 1 and path or nil
end

---@param buf integer
---@return integer cols, integer rows text area of the window showing buf
function M.win_size(buf)
    local win = vim.fn.bufwinid(buf)
    local info = vim.fn.getwininfo(
        win ~= -1 and win or vim.api.nvim_get_current_win()
    )[1]
    return info.width - info.textoff, info.height
end

-- }}}
-- protocol {{{

local function transmit(id, png, cols, rows)
    local data, out = vim.base64.encode(png), {}
    for i = 1, #data, 4096 do
        local more = i + 4096 <= #data and 1 or 0
        local ctrl = i == 1
                and ('a=T,U=1,f=100,t=d,q=2,i=%d,c=%d,r=%d,m=%d'):format(
                    id,
                    cols,
                    rows,
                    more
                )
            or ('q=2,m=%d'):format(more)
        out[#out + 1] = '\27_G'
            .. ctrl
            .. ';'
            .. data:sub(i, i + 4095)
            .. '\27\\'
    end
    vim.api.nvim_ui_send(table.concat(out))
end

---Delete images whose key starts with prefix (all when nil) from the terminal and cache.
---@param prefix? string
function M.clear(prefix)
    local out = {}
    for key, img in pairs(cache) do
        if not prefix or vim.startswith(key, prefix) then
            if img then
                out[#out + 1] = ('\27_Ga=d,d=I,i=%d,q=2\27\\'):format(img.id)
            end
            cache[key] = nil
        end
    end
    if #out > 0 then vim.api.nvim_ui_send(table.concat(out)) end
end

local function request(buf, key, cmd)
    cache[key] = false
    vim.system(vim.tbl_map(tostring, cmd), {}, function(res)
        vim.schedule(function()
            if cache[key] ~= false then -- cleared while rendering
                return
            end
            if res.code ~= 0 then
                return vim.notify_once(
                    'md_graphics: ' .. res.stderr,
                    vim.log.levels.WARN
                )
            end
            local png = res.stdout
            local function u32(i)
                local b1, b2, b3, b4 = png:byte(i, i + 3)
                return ((b1 * 256 + b2) * 256 + b3) * 256 + b4
            end
            local cols, rows = u32(17) / M.CELL_W, u32(21) / M.CELL_H -- PNG IHDR width/height, padded to cells
            if rows > #ROW then return end
            next_id = next_id + 1
            local id = ID_BASE + next_id
            transmit(id, png, cols, rows)
            local img = { id = id, hl = 'MdGraphics' .. id, lines = {} }
            vim.api.nvim_set_hl(0, img.hl, { fg = id })
            for r = 1, rows do
                img.lines[r] = PH .. ROW[r] .. PH:rep(cols - 1)
            end
            cache[key] = img
            if vim.api.nvim_buf_is_valid(buf) then
                require('render-markdown.api').render({ buf = buf })
            end
        end)
    end)
end

---Cached image for key, or nil while it rasterizes (buf re-renders when ready).
---@param buf integer
---@param key string prefix with the producer name so it can clear its own
---@param cmd fun(): any[] rasterizer argv printing a cell-padded PNG; called only on cache miss
---@return md_graphics.Image?
function M.get(buf, key, cmd)
    local img = cache[key]
    if img == nil then request(buf, key, cmd()) end
    return img or nil
end

-- }}}
-- lifecycle {{{

vim.api.nvim_create_autocmd('ColorScheme', {
    callback = function()
        for _, img in pairs(cache) do -- :hi clear drops the id colors
            if img then vim.api.nvim_set_hl(0, img.hl, { fg = img.id }) end
        end
    end,
})
vim.api.nvim_create_autocmd('VimLeavePre', {
    callback = function() M.clear() end,
})

-- }}}

return M
