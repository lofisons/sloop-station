package app.lofisons.sloop

import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.provider.MediaStore
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext

/** Asks where a file goes. A phone without the system's picker keeps it in Downloads. */
@Composable
fun saver(type: String, cannot: () -> Unit, to: (Uri) -> Unit): (String) -> Unit {
    val app = LocalContext.current
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument(type)) { if (it != null) to(it) }
    return { name -> try { ask.launch(name) } catch (_: ActivityNotFoundException) { download(app, name, type)?.let(to) ?: cannot() } }
}

private fun download(app: Context, name: String, type: String): Uri? = runCatching {
    app.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, name)
        if ('*' !in type) put(MediaStore.MediaColumns.MIME_TYPE, type)
    })
}.getOrNull()

/** What to say of a file that was written. */
fun kept(to: Uri) = if (to.authority == MediaStore.AUTHORITY) "saved in Downloads" else "saved"
