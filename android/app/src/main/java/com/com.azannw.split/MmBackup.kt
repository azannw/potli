package com.azannw.split

import android.database.sqlite.SQLiteDatabase
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Reads a Money Manager backup (.mmbak, a SQLite database) as plain JSON for the
 * app, which turns it into Potli's accounts, categories and entries
 * (src/book/mm.ts). Read only, from a copy in the app's cache that the caller
 * deletes. Columns are picked by name, so a version with more or fewer columns
 * still reads: a missing column is simply absent from the rows.
 */
object MmBackup {
  private val NEEDED = listOf("ASSETS", "ASSETGROUP", "ZCATEGORY", "INOUTCOME")

  /** Throws IllegalArgumentException("not-mm") when the file is not a Money Manager backup. */
  fun read(file: File): String {
    val db = try {
      SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS)
    } catch (e: Exception) {
      throw IllegalArgumentException("not-mm", e)
    }
    db.use { d ->
      val tables = mutableSetOf<String>()
      d.rawQuery("select name from sqlite_master where type = 'table'", null).use { c ->
        while (c.moveToNext()) tables.add(c.getString(0))
      }
      if (!tables.containsAll(NEEDED)) throw IllegalArgumentException("not-mm")
      val out = JSONObject()
      out.put("groups", table(d, "ASSETGROUP", listOf("uid", "TYPE")))
      out.put("accounts", table(d, "ASSETS", listOf("uid", "NIC_NAME", "groupUid", "ORDERSEQ")))
      out.put("cats", table(d, "ZCATEGORY", listOf("uid", "NAME", "TYPE", "pUid", "C_IS_DEL")))
      out.put(
        "entries",
        table(
          d,
          "INOUTCOME",
          listOf("uid", "assetUid", "toAssetUid", "ctgUid", "ZCONTENT", "ZDATA", "WDATE", "ZDATE", "DO_TYPE", "ZMONEY", "IS_DEL", "currencyUid"),
        ),
      )
      if ("CURRENCY" in tables) out.put("currencies", table(d, "CURRENCY", listOf("uid", "ISO", "IS_MAIN_CURRENCY")))
      return out.toString()
    }
  }

  /** Every row of a table as an object of the asked-for columns, as text. */
  private fun table(d: SQLiteDatabase, name: String, keys: List<String>): JSONArray {
    val arr = JSONArray()
    d.rawQuery("select * from \"$name\"", null).use { c ->
      val at = keys.map { c.getColumnIndex(it) }
      while (c.moveToNext()) {
        val o = JSONObject()
        keys.forEachIndexed { i, k ->
          val j = at[i]
          if (j >= 0 && !c.isNull(j)) o.put(k, c.getString(j))
        }
        arr.put(o)
      }
    }
    return arr
  }
}
