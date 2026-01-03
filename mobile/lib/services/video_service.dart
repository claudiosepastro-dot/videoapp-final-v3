import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import '../constants.dart';

class VideoService {
  final SupabaseClient _supabase = Supabase.instance.client;

  Future<void> generateVideo({
    required String prompt,
    File? imageFile,
    required String aspectRatio,
    required int duration,
    required String size,
  }) async {
    final user = _supabase.auth.currentUser;
    if (user == null) throw Exception('Not authenticated');

    // 0. Check Permissions & Credits (Logic moved to RPC mostly, but good to check locally if possible)
    final profile = await _supabase
        .from('profiles')
        .select('credits, can_generate, is_admin')
        .eq('id', user.id)
        .single();
    
    final credits = profile['credits'] as int? ?? 0;
    final canGenerate = profile['can_generate'] as bool? ?? true;
    final isAdmin = profile['is_admin'] as bool? ?? false;

    if (!canGenerate) {
      throw Exception('You do not have permission to generate videos.');
    }

    final cost = size == 'large' ? 50 : 25;
    if (!isAdmin && credits < cost) {
      throw Exception('Insufficient credits. Need $cost but have $credits.');
    }

    String? imageUrl;

    // 1. Upload Image if exists
    if (imageFile != null) {
      final fileExt = imageFile.path.split('.').last;
      final fileName = '${DateTime.now().millisecondsSinceEpoch}.$fileExt';
      final filePath = '${user.id}/$fileName';

      await _supabase.storage.from('uploads').upload(
            filePath,
            imageFile,
            fileOptions: const FileOptions(cacheControl: '3600', upsert: false),
          );

      imageUrl = _supabase.storage.from('uploads').getPublicUrl(filePath);
    }

    // 2. Deduct Credits (if not admin)
    if (!isAdmin) {
      final success = await _supabase.rpc('deduct_credits', params: {
        'amount': cost,
        'description': 'Generating: ${prompt.length > 50 ? prompt.substring(0, 50) : prompt}...',
      });
      
      if (success == false) {
          throw Exception("Transaction failed: Insufficient credits or server error.");
      }
    }

    // 3. Create Initial DB Record
    final videoRecord = await _supabase.from('videos').insert({
      'user_id': user.id,
      'prompt': prompt,
      'status': 'starting',
      'video_url': imageUrl, // Saving ref image URL temporarily here as per web app flow logic? 
                             // Wait, web app saves `video_url: imageUrl` initially. 
                             // Real video URL comes later.
    }).select().single();

    try {
      // 4. Call Grsai API
      final apiUrl = Uri.parse('${AppConstants.grsaiApiUrl}/v1/video/sora-video');
      final body = {
        'prompt': prompt,
        'model': 'sora-2',
        'webHook': '-1',
        'aspectRatio': aspectRatio,
        'duration': duration,
        // 'size' param might not be supported directly by API payload based on referenced file, 
        // but web app passes it in options. 
        // Checking web app logic again: 
        // `options = { aspectRatio, duration, size }`
        // `body: ... ...options`
        // So yes, it passes size.
        'size': size,
      };

      if (imageUrl != null) {
        body['url'] = imageUrl;
      }

      final response = await http.post(
        apiUrl,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ${AppConstants.grsaiApiKey}',
        },
        body: jsonEncode(body),
      );

      if (response.statusCode != 200) {
        final error = jsonDecode(response.body);
        throw Exception(error['message'] ?? 'API Error: ${response.statusCode}');
      }

      final data = jsonDecode(response.body);
      final taskId = data['data']['id']; // Verify structure: response.data.id

      if (taskId == null) throw Exception('Failed to get Task ID');

      // 5. Update DB
      await _supabase.from('videos').update({
        'task_id': taskId,
        'status': 'pending',
      }).eq('id', videoRecord['id']);

    } catch (e) {
      // Mark failed
      await _supabase.from('videos').update({
        'status': 'failed',
      }).eq('id', videoRecord['id']);
      rethrow;
    }
  }

  Future<Map<String, dynamic>> getResult(String taskId) async {
    final apiUrl = Uri.parse('${AppConstants.grsaiApiUrl}/v1/draw/result');
    final response = await http.post(
      apiUrl,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ${AppConstants.grsaiApiKey}',
      },
      body: jsonEncode({'id': taskId}),
    );

    if (response.statusCode != 200) {
      throw Exception('Failed to get result: ${response.statusCode}');
    }

    return jsonDecode(response.body);
  }
}
