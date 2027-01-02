package io.github.jkusa87art.video

import android.Manifest
import android.app.Activity
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.Settings
import android.text.Editable
import android.text.TextUtils
import android.text.TextWatcher
import android.util.LruCache
import android.util.Size
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.BaseAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.GridView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import java.util.Locale
import java.util.concurrent.Executors

internal data class LocalVideo(val id: Long, val uri: Uri, val name: String, val duration: Long)

/** Wspólne dla listy i odtwarzacza: ustawienia, język wybrany w programie i kolejka odtwarzania. */
internal object Local {
    @Volatile var queue: List<LocalVideo> = emptyList()

    fun prefs(c: Context) = c.getSharedPreferences("local", Context.MODE_PRIVATE)

    fun localized(base: Context): Context {
        val lang = prefs(base).getString("lang", null) ?: return base
        val cfg = Configuration(base.resources.configuration)
        cfg.setLocale(Locale.forLanguageTag(lang))
        return base.createConfigurationContext(cfg)
    }

    fun picker(type: String): Intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type)
    /** Telewizor zwykle nie ma okna wyboru pliku, tylko zaślepkę z komunikatem „Żadna aplikacja nie może obsłużyć tej operacji”. Filmy, także z pendrive’a, są wtedy na liście. */
    fun canPick(c: Context, type: String) = !c.packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK) ||
        picker(type).resolveActivity(c.packageManager)?.packageName?.contains("stub", true) == false

    fun time(ms: Long): String {
        val s = ms / 1000
        return if (s >= 3600) String.format(Locale.ROOT, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60)
        else String.format(Locale.ROOT, "%d:%02d", s / 60, s % 60)
    }
}

/** Filmy z pamięci telefonu: lista z miniaturami, wyszukiwanie po nazwie i otwieranie pojedynczego pliku. Działa bez internetu. */
class LocalActivity : Activity() {
    private companion object { const val PICK = 1; const val PERM = 2 }

    private val io = Executors.newFixedThreadPool(3)
    private val thumbs = object : LruCache<Long, Bitmap>(24 * 1024 * 1024) {
        override fun sizeOf(key: Long, value: Bitmap) = value.byteCount
    }
    private var all: List<LocalVideo> = emptyList()
    private var shown: List<LocalVideo> = emptyList()
    private var asked = 0L
    private var dark = true
    private lateinit var grid: GridView
    private lateinit var search: EditText
    private lateinit var note: TextView
    private lateinit var allow: Button
    private val tv by lazy { packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK) }

    override fun attachBaseContext(base: Context) = super.attachBaseContext(Local.localized(base))

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    @Suppress("DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        dark = Local.prefs(this).getBoolean("dark", true)
        val back = Color.parseColor(if (dark) "#0F0F0F" else "#FFFFFF")
        val ink = Color.parseColor(if (dark) "#F1F1F1" else "#0F0F0F")
        val soft = Color.parseColor(if (dark) "#AAAAAA" else "#606060")
        val panel = Color.parseColor(if (dark) "#272727" else "#F2F2F2")
        title = getString(R.string.local_title)
        if (dark || Build.VERSION.SDK_INT >= 26) { window.statusBarColor = back; window.navigationBarColor = back }
        if (!dark && Build.VERSION.SDK_INT >= 26) window.decorView.systemUiVisibility =
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR

        fun pill(color: Int) = GradientDrawable().apply { cornerRadius = dp(20).toFloat(); setColor(color) }
        fun button(id: Int, main: Boolean, act: () -> Unit) = Button(this).apply {
            setText(id); isAllCaps = false; textSize = 14f; minHeight = dp(40); minimumHeight = dp(40)
            setPadding(dp(16), 0, dp(16), 0); stateListAnimator = null
            fun paint(focus: Boolean) {
                // na telewizorze pełny kolor i biała obwódka znaczą tylko jedno: ten przycisk jest zaznaczony
                val full = focus || (main && !tv)
                background = pill(if (full) Color.parseColor("#FF7A1A") else panel).apply { if (focus) setStroke(dp(4), Color.WHITE) else if (main && tv) setStroke(dp(2), Color.parseColor("#FF7A1A")) }
                setTextColor(if (full) Color.parseColor("#0F0F0F") else ink)
            }
            paint(false); setOnFocusChangeListener { _, f -> paint(f) }
            setOnClickListener { act() }
        }

        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(back) }
        val head = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(dp(4), dp(6), dp(12), dp(6)) }
        head.addView(TextView(this).apply {
            text = "←"; textSize = 24f; setTextColor(ink); gravity = Gravity.CENTER
            contentDescription = getString(R.string.local_back); isFocusable = true
            setOnFocusChangeListener { _, f -> setTextColor(if (f) Color.parseColor("#0F0F0F") else ink); background = if (f) pill(Color.parseColor("#FF7A1A")).apply { setStroke(dp(4), Color.WHITE) } else null }
            setOnClickListener { finish() }
        }, LinearLayout.LayoutParams(dp(48), dp(48)))
        head.addView(TextView(this).apply {
            text = getString(R.string.local_title); textSize = 18f; setTextColor(ink); maxLines = 2; ellipsize = TextUtils.TruncateAt.END
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        if (Local.canPick(this, "video/*")) head.addView(button(R.string.local_open, false) { pick() })
        root.addView(head)

        search = EditText(this).apply {
            hint = getString(R.string.local_search); setHintTextColor(soft); setTextColor(ink); textSize = 15f
            isSingleLine = true; background = pill(panel); setPadding(dp(16), 0, dp(16), 0)
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun afterTextChanged(s: Editable?) = filter()
            })
        }
        root.addView(search, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(42)).apply { setMargins(dp(12), dp(2), dp(12), dp(8)) })

        note = TextView(this).apply { textSize = 15f; setTextColor(soft); gravity = Gravity.CENTER; setPadding(dp(28), dp(20), dp(28), dp(14)); visibility = View.GONE }
        root.addView(note)
        allow = button(R.string.local_allow, true) { ask() }.apply { visibility = View.GONE }
        root.addView(allow, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(42)).apply { gravity = Gravity.CENTER_HORIZONTAL; bottomMargin = dp(10) })

        grid = GridView(this).apply {
            numColumns = GridView.AUTO_FIT; columnWidth = dp(165); stretchMode = GridView.STRETCH_COLUMN_WIDTH
            horizontalSpacing = dp(10); verticalSpacing = dp(12); setPadding(dp(12), dp(4), dp(12), dp(16)); clipToPadding = false
            isDrawSelectorOnTop = true; selector = GradientDrawable().apply { cornerRadius = dp(10).toFloat(); setColor(Color.parseColor("#33FF7A1A")); setStroke(dp(3), Color.parseColor("#FF7A1A")) }
            setOnItemClickListener { _, _, i, _ -> play(i) }
        }
        grid.adapter = object : BaseAdapter() {
            override fun getCount() = shown.size
            override fun getItem(i: Int) = shown[i]
            override fun getItemId(i: Int) = shown[i].id
            override fun getView(i: Int, old: View?, parent: ViewGroup): View {
                val card = old as? LinearLayout ?: LinearLayout(this@LocalActivity).apply {
                    orientation = LinearLayout.VERTICAL
                    val box = object : FrameLayout(this@LocalActivity) {
                        override fun onMeasure(w: Int, h: Int) = super.onMeasure(w, View.MeasureSpec.makeMeasureSpec(View.MeasureSpec.getSize(w) * 9 / 16, View.MeasureSpec.EXACTLY))
                    }
                    box.background = GradientDrawable().apply { cornerRadius = dp(10).toFloat(); setColor(panel) }
                    box.clipToOutline = true
                    box.addView(ImageView(this@LocalActivity).apply { scaleType = ImageView.ScaleType.CENTER_CROP }, FrameLayout.LayoutParams(-1, -1))
                    box.addView(TextView(this@LocalActivity).apply {
                        textSize = 11f; setTextColor(Color.WHITE); setPadding(dp(5), dp(1), dp(5), dp(1))
                        background = GradientDrawable().apply { cornerRadius = dp(4).toFloat(); setColor(Color.parseColor("#CC000000")) }
                    }, FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.END).apply { setMargins(0, 0, dp(6), dp(6)) })
                    addView(box, LinearLayout.LayoutParams(-1, -2))
                    addView(TextView(this@LocalActivity).apply {
                        textSize = 13f; setTextColor(ink); setLines(2); ellipsize = TextUtils.TruncateAt.END; setPadding(dp(2), dp(5), dp(2), 0)
                    }, LinearLayout.LayoutParams(-1, -2))
                }
                val v = shown[i]
                val box = card.getChildAt(0) as FrameLayout
                (card.getChildAt(1) as TextView).text = v.name
                (box.getChildAt(1) as TextView).apply { text = Local.time(v.duration); visibility = if (v.duration > 0) View.VISIBLE else View.GONE }
                thumb(box.getChildAt(0) as ImageView, v)
                return card
            }
        }
        root.addView(grid, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
        grid.requestFocus()
    }

    override fun onStart() { super.onStart(); load() }

    override fun onDestroy() { io.shutdownNow(); super.onDestroy() }

    // ---- uprawnienia: tylko filmy; na Androidzie 14 można wskazać pojedyncze
    private fun wanted(): Array<String> = when {
        Build.VERSION.SDK_INT >= 34 -> arrayOf(Manifest.permission.READ_MEDIA_VIDEO, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED)
        Build.VERSION.SDK_INT >= 33 -> arrayOf(Manifest.permission.READ_MEDIA_VIDEO)
        else -> arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
    }
    private fun has(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    private fun everything() = has(wanted()[0])
    private fun some() = wanted().any { has(it) }

    private fun ask() { asked = SystemClock.elapsedRealtime(); requestPermissions(wanted(), PERM) }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, permissions, results)
        if (code != PERM) return
        // system odmówił od razu, bez okna: zgodę można już włączyć tylko w ustawieniach aplikacji
        if (!some() && SystemClock.elapsedRealtime() - asked < 600 && !shouldShowRequestPermissionRationale(wanted()[0])) {
            try { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))) } catch (_: Exception) { /* brak ekranu */ }
        }
        load()
    }

    // ---- lista
    private fun load() {
        if (!some()) { all = emptyList(); filter(); return }
        io.execute {
            val found = ArrayList<LocalVideo>()
            try {
                val base = if (Build.VERSION.SDK_INT >= 29) MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL) else MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                contentResolver.query(base, arrayOf(MediaStore.Video.Media._ID, MediaStore.Video.Media.DISPLAY_NAME, MediaStore.Video.Media.DURATION),
                    null, null, MediaStore.Video.Media.DATE_ADDED + " DESC")?.use { c ->
                    while (c.moveToNext()) {
                        val id = c.getLong(0)
                        found.add(LocalVideo(id, ContentUris.withAppendedId(base, id), c.getString(1) ?: id.toString(), c.getLong(2)))
                    }
                }
            } catch (e: Exception) { android.util.Log.w("PakerVideo", "Video list unavailable", e) }
            runOnUiThread { if (!isDestroyed) { all = found; filter() } }
        }
    }

    private fun filter() {
        val q = search.text.toString().trim().lowercase()
        shown = if (q.isEmpty()) all else all.filter { it.name.lowercase().contains(q) }
        (grid.adapter as BaseAdapter).notifyDataSetChanged()
        note.setText(if (some()) R.string.local_empty else R.string.local_perm)
        note.visibility = if (shown.isEmpty()) View.VISIBLE else View.GONE
        allow.setText(if (some()) R.string.local_more else R.string.local_allow)
        allow.visibility = if (everything()) View.GONE else View.VISIBLE
        search.visibility = if (all.isEmpty()) View.GONE else View.VISIBLE
        // pilot zaczyna od tego, co jest do zrobienia; po zgodzie przechodzi na listę filmów
        if (tv) { if (shown.isNotEmpty()) { if (currentFocus == null || currentFocus === allow) grid.requestFocus() } else if (allow.visibility == View.VISIBLE && (currentFocus == null || currentFocus === grid)) allow.requestFocus() }
    }

    private fun thumb(view: ImageView, v: LocalVideo) {
        view.tag = v.id
        val ready = thumbs.get(v.id)
        view.setImageBitmap(ready)
        if (ready != null || io.isShutdown) return
        io.execute {
            if (view.tag != v.id) return@execute // karta pokazuje już inny film
            val bmp = try {
                if (Build.VERSION.SDK_INT >= 29) contentResolver.loadThumbnail(v.uri, Size(480, 270), null)
                else @Suppress("DEPRECATION") MediaStore.Video.Thumbnails.getThumbnail(contentResolver, v.id, MediaStore.Video.Thumbnails.MINI_KIND, null)
            } catch (_: Exception) { null } ?: return@execute
            thumbs.put(v.id, bmp)
            runOnUiThread { if (view.tag == v.id) view.setImageBitmap(bmp) }
        }
    }

    private fun play(i: Int) {
        val v = shown.getOrNull(i) ?: return
        Local.queue = shown
        startActivity(Intent(this, PlayerActivity::class.java).setData(v.uri).putExtra("index", i))
    }

    // ---- pojedynczy plik wskazany w oknie systemu (nie wymaga uprawnień)
    @Suppress("DEPRECATION")
    private fun pick() {
        try { startActivityForResult(Local.picker("video/*"), PICK) }
        catch (_: Exception) { Toast.makeText(this, R.string.no_app, Toast.LENGTH_SHORT).show() }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(code, result, data)
        val uri = data?.data
        // trwałe prawo do pliku, żeby widżet mógł go wznowić po ponownym uruchomieniu telefonu
        if (code == PICK && result == RESULT_OK && uri != null) try { contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (_: Exception) { /* nie każde źródło na to pozwala */ }
        if (code == PICK && result == RESULT_OK && uri != null)
            startActivity(Intent(this, PlayerActivity::class.java).setData(uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
    }
}
